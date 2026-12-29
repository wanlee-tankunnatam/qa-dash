// งาน test case: ผลรันจากเว็บ qa-test-reports · ตั๋วออกแบบเคส · เรื่องที่ยังไม่มีตั๋ว — pure functions
import type { QaIssue } from './qaplan.js'

export const REPORTS_SITE = 'https://wanlee-tankunnatam.github.io/qa-test-reports/'
const RUN_PINS = 2

export interface CaseReport {
  url: string
  project: string
  title: string
  updated: string // YYYY-MM-DD จากหน้า hub
  total: number // ไม่นับเคสที่ข้าม
  untested: number
  fail: number
  blocked: number // พัก + ติดบล็อก
  keys?: string[] // เลขตั๋วที่รายงานอ้างถึง
  ticket?: string // ตั๋ว [QA] ที่อ้างถึงตารางนี้ · '' = ไม่มี · undefined = ไม่ได้เช็ก (ตารางเก่า)
  ticketStatus?: string
  ticketAssignee?: string
}

export const ticketKeys = (text: string): string[] =>
  [...new Set((text.match(/\b(?:TKRD|TKH|TAKRA|TAK|TI|SRS)-\d+/gi) ?? []).map((k) => k.toUpperCase()))]

export function parseHub(html: string): { url: string; title: string; updated: string; hubKeys: string[] }[] {
  const out: { url: string; title: string; updated: string; hubKeys: string[] }[] = []
  for (const m of html.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const [, attrs, body] = m
    const url = attrs.match(/data-href="([^"]*)"/)?.[1]
    if (!url || !attrs.includes('data-type="test"') || /class="[^"]*cancelled/.test(attrs)) continue
    if (!url.startsWith(REPORTS_SITE) || !/-test-cases-table[\w-]*\.html($|[?#])/.test(url)) continue
    const title = body.match(/class="rlink"[^>]*>([\s\S]*?)<\/a>/)?.[1].replace(/<[^>]*>/g, '').trim()
    const updated = body.match(/class="c-date">\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? ''
    const hubKeys = ticketKeys(attrs.replace(/data-href="[^"]*"/, '') + body)
    out.push({ url, title: title || url.split('/').at(-1)!, updated, hubKeys })
  }
  return out
}

/** นับแบบเดียวกับหน้า hub: จาก JSON ใน #store-data เทียบกับ data-uid ของแถว */
export function countCases(html: string): Pick<CaseReport, 'total' | 'untested' | 'fail' | 'blocked'> | null {
  const raw = html.match(/<script id="store-data"[^>]*>([\s\S]*?)<\/script>/)
  if (!raw) return null
  let store: Record<string, { st?: string } | undefined>
  try {
    store = JSON.parse(raw[1] || '{}')
  } catch {
    return null
  }
  const ids = new Set([...html.matchAll(/data-uid="(tc-\d+)"/g)].map((m) => m[1]))
  if (!ids.size) return null
  const c: Record<string, number> = { pass: 0, fail: 0, hold: 0, block: 0, skip: 0 }
  for (const id of ids) {
    const st = store[id]?.st
    if (st && st in c) c[st]++
  }
  const total = ids.size - c.skip
  return { total, untested: Math.max(0, total - c.pass - c.fail - c.hold - c.block), fail: c.fail, blocked: c.hold + c.block }
}

/** ชุดที่จะรัน: ชุดที่หยิบไว้แล้วอยู่ต่อจนหมด ไม่ถูกชุดใหม่แทรก · ว่างค่อยเติมชุดใหม่สุด (เดือนนี้กับเดือนก่อน) */
export function pinRuns(prev: string[], reports: CaseReport[], today: string): string[] {
  const d = new Date(`${today.slice(0, 7)}-01T12:00:00`)
  d.setMonth(d.getMonth() - 1)
  const cutoff = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  const open = new Map(reports.filter((r) => r.untested > 0).map((r) => [r.url, r]))
  const keep = prev.filter((u) => open.has(u))
  const rest = [...open.values()]
    .filter((r) => r.updated >= cutoff && !keep.includes(r.url))
    .sort((a, b) => b.updated.localeCompare(a.updated))
  return [...keep, ...rest.map((r) => r.url)].slice(0, RUN_PINS)
}

export const isDesignTicket = (i: QaIssue): boolean =>
  /test ?case|เทสเคส|เคสทดสอบ/i.test(i.summary) || !!i.labels?.includes('qa-test-design')

/** งานของเรานอกคิวเทส: ตั๋วที่ assign ให้เราและเพิ่งเปิดหรือขยับใน 14 วัน (ไม่นับ Epic และตั๋วออกแบบเคสที่มีหัวข้อของมันแล้ว) */
export function sideTasks(mine: QaIssue[], queued: Set<string>, today: string): QaIssue[] {
  const since = recentSince(today)
  return mine
    .filter((i) => i.type !== 'Epic' && !isDesignTicket(i) && !queued.has(i.key) && i.updated.slice(0, 10) >= since)
    .sort((a, b) => b.updated.localeCompare(a.updated))
}

export const designQueue = (mine: QaIssue[]): QaIssue[] =>
  mine
    .filter(isDesignTicket)
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || a.created.localeCompare(b.created))

/** งานฟีเจอร์ของ dev ที่ต้องมี test case: Story หรือ Task ที่ไม่ใช่งาน QA/DevOps/POC */
export const isFeature = (i: QaIssue): boolean =>
  (i.type === 'Story' || i.type === 'Task') &&
  !/^\s*\[(QA|DevOps|POC|Decision|Infra|Legal|Defect|Bug)\]/i.test(i.summary) &&
  !isDesignTicket(i)

// งานของ QA ดูเฉพาะใบพร้อมทดสอบ
export const isReady = (i: QaIssue): boolean => i.status.toLowerCase() === 'ready to test'

/**
 * ฟีเจอร์ที่ยังไม่มีทั้งตั๋วออกแบบเคสและเคสที่เขียนไว้
 * written = เลขตั๋วที่พบในรายงานบนเว็บหรือใน case doc ของโปรเจกต์
 */
export function missingDesign(
  items: QaIssue[],
  tickets: QaIssue[],
  dismissed: string[],
  written: Set<string>
): QaIssue[] {
  const design = tickets.filter(isDesignTicket)
  const named = new Set(design.flatMap((t) => ticketKeys(t.summary)))
  const has = (i: QaIssue) =>
    written.has(i.key) ||
    named.has(i.key) ||
    design.some((t) => t.parentKey === i.key) ||
    // ตั๋วออกแบบใต้ Epic เดียวกันนับเฉพาะที่เปิดหลังฟีเจอร์ — ตั๋วเก่าไม่ครอบฟีเจอร์ที่เพิ่มทีหลัง
    design.some((t) => !!i.parentKey && t.parentKey === i.parentKey && t.created >= i.created)
  return items
    .filter((i) => isReady(i) && isFeature(i) && !dismissed.includes(i.key) && !has(i))
    .sort((a, b) => b.created.localeCompare(a.created))
}

// ตั๋วงานของตาราง = ตั๋วที่ชื่อเป็นงาน QA (ตั๋ว Story / Bug ที่อ้างถึงตารางไม่นับ)
export const isTableTicket = (i: QaIssue): boolean => /\[QA\]|^\s*QA\s*[:\-–]/i.test(i.summary) || isDesignTicket(i)

export const recentSince = (today: string): string => {
  const d = new Date(`${today}T12:00:00`)
  d.setDate(d.getDate() - 14)
  return d.toISOString().slice(0, 10)
}

/** ตาราง test case ช่วง 14 วันที่ยังไม่มีตั๋ว */
export const tablesWithoutTicket = (reports: CaseReport[], dismissed: string[], today: string): CaseReport[] =>
  reports.filter((r) => r.ticket === '' && r.updated >= recentSince(today) && !dismissed.includes(r.url))

export const tableTicketTitle = (r: CaseReport): string => `[QA] ${r.title} - Manual test ${r.total} เคส`

export const designTitle = (i: QaIssue): string => `[Test Case] ออกแบบ Test Case — ${i.summary}`

/** ตั๋ว QA ของคนอื่น → เลขตั๋วที่เป็นงานของเขา: ตัวตั๋วเองและใบแม่ */
export const otherQaKeys = (tickets: QaIssue[]): string[] =>
  [...new Set(tickets.filter(isTableTicket).flatMap((t) => (t.parentKey ? [t.key, t.parentKey] : [t.key])))]

/** ชุดรันเคสที่ตั๋วเป็นของคนอื่น (ยังไม่มีผู้รับ หรือไม่รู้ว่าเราชื่ออะไร = ยังแสดง) */
export const isOthersReport = (r: CaseReport, me: string | undefined): boolean =>
  !!me && !!r.ticket && !!r.ticketAssignee && r.ticketAssignee !== '-' && r.ticketAssignee !== me

