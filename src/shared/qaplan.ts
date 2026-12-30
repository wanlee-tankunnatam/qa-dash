// แผน QA รายวันแบบต่อเนื่อง — pure functions (ไม่ import อะไร ทดสอบด้วย node ได้ตรง ๆ)
// กติกา: ใบที่วางวันไว้แล้วอยู่ที่เดิม · ค้างแล้วเลื่อนไปวันนี้ · วันล้นดันไปวันทำงานถัดไป

export interface QaIssue {
  key: string
  summary: string
  status: string
  statusCategory?: string
  priority: string
  type: string
  assignee: string
  reporter: string
  created: string
  updated: string
  dueDate?: string
  parentKey?: string
  parentSummary?: string
  labels?: string[]
}

export interface PlanItem {
  day: string
  moved: number
}

export interface PlanState {
  plan: Record<string, PlanItem>
  ticked: Record<string, string> // key → YYYY-MM-DD ที่ติ๊กว่าทำแล้ว
  plannedOn?: string
  featureDays?: Record<string, string[]> // วันที่ไม่รับคิวตั๋ว → ใบที่ถูกเลื่อนออกจากวันนั้น
  leaveDays?: string[] // ในจำนวนนั้น วันไหนคือลางาน
  holidayDays?: string[] // วันไหนคือวันหยุดที่กดเอง (ที่เหลือคือเทสฟีเจอร์ทั้งวัน)
}

export const QA_PROJECTS: Record<string, string> = {
  TKRD: 'takra-radar',
  TKH: 'takra-hub',
  TAKRA: 'takra-ai',
  TAK: 'takra-rerun',
  TI: 'takra-insight',
  SRS: 'seminar-registration',
}
// 0 = อาทิตย์ (ตาม Date.getDay)
export const QA_FOCUS: Record<number, string[]> = {
  1: ['TKRD'],
  2: ['TKH'],
  3: ['TAK'],
  4: ['TI', 'SRS'],
  5: ['TAKRA'],
}
export const CAPACITY = 8
const SLOTS_FOCUS = 3
const HORIZON = 5
const HOLIDAYS = new Set(['2026-12-31', '2027-01-01'])
const PRIORITY: Record<string, number> = { Highest: 40, High: 25, Medium: 10, Low: 3, Lowest: 1 }
const RISK_WORDS = ['ชำระ', 'คืนเงิน', 'จ่าย', 'ค่าคอม', 'subscription', 'payment', 'beam', 'security',
  'รั่ว', 'ข้ามร้าน', 'สิทธิ์', 'ระงับ', 'login', 'เข้าสู่ระบบ']

export const projectOf = (key: string): string => key.split('-')[0]

export function localYMD(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const parseYMD = (s: string): Date => new Date(`${s}T12:00:00`)
const addDays = (s: string, n: number): string => {
  const d = parseYMD(s)
  d.setDate(d.getDate() + n)
  return localYMD(d)
}

export function workdays(from: string, count: number): string[] {
  const out: string[] = []
  for (let d = from; out.length < count; d = addDays(d, 1)) {
    const dow = parseYMD(d).getDay()
    if (dow !== 0 && dow !== 6 && !HOLIDAYS.has(d)) out.push(d)
  }
  return out
}

/** วันทำงานที่ยังรับคิวตั๋วได้ (ข้ามวันเทสฟีเจอร์) */
export function openDays(from: string, count: number, featureDays: Record<string, string[]> = {}): string[] {
  return workdays(from, count + Object.keys(featureDays).length)
    .filter((d) => !(d in featureDays))
    .slice(0, count)
}

/** วันทำงานก่อนหน้า (จันทร์ → ศุกร์) */
export function prevWorkday(today: string): string {
  let d = addDays(today, -1)
  while (workdays(d, 1)[0] !== d) d = addDays(d, -1)
  return d
}

export const nextDay = (ymd: string): string => addDays(ymd, 1)

/** งานที่พิมพ์เอง นอกเหนือจากตั๋ว เช่น เตรียมคอมสำหรับเทส */
export interface ExtraTask {
  id: string
  day: string
  text: string
  done: boolean
}

export type ExtraAction =
  | { type: 'add'; day: string; text: string }
  | { type: 'tick'; id: string; done: boolean }
  | { type: 'remove'; id: string }

export function applyExtra(list: ExtraTask[], action: ExtraAction, today: string, id: string): ExtraTask[] {
  if (action.type === 'add') {
    const text = action.text.trim()
    if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(action.day)) return list
    // จดย้อนหลัง = ทำไปแล้ว
    return [...list, { id, day: action.day, text, done: action.day < today }]
  }
  if (action.type === 'remove') return list.filter((t) => t.id !== action.id)
  return list.map((t) =>
    t.id !== action.id
      ? t
      : // ติ๊กงานที่ค้างมา ให้นับเป็นงานของวันที่ทำเสร็จ
        { ...t, done: action.done, day: action.done && !t.done && t.day < today ? today : t.day }
  )
}

/** งานของวันที่เลือก · วันปัจจุบันรวมงานที่ค้างมาและงานที่ทำในวันหยุดก่อนหน้าวันนั้นด้วย */
export function extrasFor(list: ExtraTask[], day: string, current: boolean, today: string): ExtraTask[] {
  return list.filter((t) => t.day === day || (current && ((!t.done && t.day < day) || t.day === today)))
}

export interface QaPast {
  day: string
  moved: QaIssue[]
}

/** ปิดแล้ว (Done) · ใบที่ย้ายออกจาก Ready to test แต่ยังไม่ปิด = ตีกลับ */
export const isClosed = (i: QaIssue): boolean => i.statusCategory === 'done' || i.status.toLowerCase() === 'done'

/** รายงานงานที่ทำในช่วงวันที่เลือก */
export interface QaReport {
  from: string
  to: string
  parts: ReportPart[] // ใบที่เราย้ายออกจาก Ready to test แยกตามวัน (ช่วงยาวเกิน 31 วัน แยกตามเดือน)
  bugs: QaIssue[] // บั๊กที่เราเปิด
  extras: ExtraTask[] // งานอื่น ๆ ที่จดไว้ในแอป
}

export interface ReportPart {
  from: string
  to: string
  moved: QaIssue[]
}

export const REPORT_MAX_DAYS = 366

/** วันในช่วง from..to (รวมสองปลาย) */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let d = from; d <= to && out.length <= REPORT_MAX_DAYS; d = nextDay(d)) out.push(d)
  return out
}

/** แบ่งช่วงสำหรับดึงจาก Jira: ไม่เกิน 31 วัน = ทีละวัน · ยาวกว่านั้น = ทีละเดือนปฏิทิน */
export function reportRanges(from: string, to: string): { from: string; to: string }[] {
  const days = daysBetween(from, to)
  if (days.length <= 31) return days.map((d) => ({ from: d, to: d }))
  const out: { from: string; to: string }[] = []
  for (const d of days) {
    const last = out[out.length - 1]
    if (last && last.from.slice(0, 7) === d.slice(0, 7)) last.to = d
    else out.push({ from: d, to: d })
  }
  return out
}

/** ตัวเลขแยกรายโปรเจกต์ (เฉพาะโปรเจกต์ที่มีงาน เรียงตามจำนวนงาน) */
export function reportByProject(r: QaReport): { id: string; name: string; moved: number; done: number; back: number; bugs: number }[] {
  const moved = [...new Map(r.parts.flatMap((p) => p.moved).map((i) => [i.key, i])).values()]
  return Object.entries(QA_PROJECTS)
    .map(([id, name]) => {
      const mine = moved.filter((i) => projectOf(i.key) === id)
      const done = mine.filter(isClosed).length
      return { id, name, moved: mine.length, done, back: mine.length - done, bugs: r.bugs.filter((i) => projectOf(i.key) === id).length }
    })
    .filter((p) => p.moved + p.bugs > 0)
    .sort((a, b) => b.moved + b.bugs - (a.moved + a.bugs))
}

/** รายงานเฉพาะโปรเจกต์เดียว ('' = ทั้งหมด) · งานอื่นที่จดเองไม่มีโปรเจกต์ จึงแสดงเฉพาะตอนดูทั้งหมด */
export function reportFor(r: QaReport, proj: string): QaReport {
  if (!proj) return r
  const mine = (list: QaIssue[]) => list.filter((i) => projectOf(i.key) === proj)
  return { ...r, parts: r.parts.map((p) => ({ ...p, moved: mine(p.moved) })), bugs: mine(r.bugs), extras: [] }
}

/** ตัวเลขแยกตาม Epic/ตั๋วแม่ · ใบที่ไม่มีตั๋วแม่รวมเป็นกลุ่ม "ไม่ระบุ Epic" ไว้ท้ายสุด */
export function reportByEpic(r: QaReport): { key: string; name: string; moved: number; done: number; back: number; bugs: number }[] {
  const moved = [...new Map(r.parts.flatMap((p) => p.moved).map((i) => [i.key, i])).values()]
  const groups = new Map<string, { key: string; name: string; moved: number; done: number; back: number; bugs: number }>()
  const of = (i: QaIssue) => {
    const key = i.parentKey ?? ''
    if (!groups.has(key)) groups.set(key, { key, name: key ? (i.parentSummary ?? key) : 'ไม่ระบุ Epic', moved: 0, done: 0, back: 0, bugs: 0 })
    return groups.get(key)!
  }
  for (const i of moved) {
    const g = of(i)
    g.moved++
    if (isClosed(i)) g.done++
    else g.back++
  }
  for (const i of r.bugs) of(i).bugs++
  return [...groups.values()].sort((a, b) => Number(!a.key) - Number(!b.key) || b.moved + b.bugs - (a.moved + a.bugs))
}

/** ข้อความสรุปสำหรับคัดลอกไปส่ง */
export function reportText(r: QaReport, baseUrl: string): string {
  const keys = (list: QaIssue[]) => [...new Map(list.map((i) => [i.key, i])).values()]
  const moved = keys(r.parts.flatMap((d) => d.moved))
  const done = moved.filter(isClosed)
  const back = moved.filter((i) => !isClosed(i))
  const extras = r.extras.filter((t) => t.done)
  const line = (i: QaIssue) => `- ${i.key} ${i.summary} (${i.status})\n  ${baseUrl}/browse/${i.key}`
  const part = (title: string, list: string[]) => (list.length ? [`${title} ${list.length}`, ...list, ''] : [])
  const projects = reportByProject(r).map(
    (p) => `- ${p.name}: ทดสอบ ${p.moved} · ผ่าน ${p.done} · ตีกลับ ${p.back} · เปิดบั๊ก ${p.bugs}`
  )
  // ดูโปรเจกต์เดียว → แยกตาม Epic ต่อท้ายด้วย
  const epics =
    projects.length === 1
      ? reportByEpic(r).map(
          (e) => `- ${e.key ? `${e.key} ` : ''}${e.name}: ทดสอบ ${e.moved} · ผ่าน ${e.done} · ตีกลับ ${e.back} · เปิดบั๊ก ${e.bugs}`
        )
      : []
  return [
    `สรุปงาน QA ${r.from === r.to ? r.from : `${r.from} ถึง ${r.to}`}`,
    `ทดสอบ ${moved.length} ใบ · ผ่าน (Done) ${done.length} · ตีกลับ ${back.length} · เปิดบั๊ก ${r.bugs.length} · งานอื่น ${extras.length}`,
    '',
    ...(projects.length > 1 ? ['แยกรายโปรเจกต์', ...projects, ''] : []),
    ...(epics.length ? ['แยกตาม Epic', ...epics, ''] : []),
    ...part('ผ่าน (Done)', done.map(line)),
    ...part('ตีกลับ', back.map(line)),
    ...part('เปิดบั๊ก', r.bugs.map(line)),
    ...part('งานอื่น', extras.map((t) => `- ${t.day} ${t.text}`)),
  ]
    .join('\n')
    .trim()
}

export const ageDays = (issue: QaIssue, today: string): number =>
  Math.round((parseYMD(today).getTime() - parseYMD(issue.updated.slice(0, 10)).getTime()) / 864e5)

export function score(issue: QaIssue, fresh: Set<string>, today: string): number {
  let s = PRIORITY[issue.priority] ?? 10
  if (fresh.has(issue.key)) s += 20
  if (RISK_WORDS.some((w) => issue.summary.toLowerCase().includes(w))) s += 15
  if (issue.type === 'Bug') s += 10
  if (issue.dueDate && issue.dueDate < today) s += 10
  if (ageDays(issue, today) > 30) s -= 10
  return s
}

export interface ReplanInput {
  ready: QaIssue[] // ตั๋ว Ready to test ทั้งหมด ณ ตอนนี้
  entered: Set<string> // เพิ่งเข้า Ready to test ตั้งแต่แผนก่อน
  fresh: Set<string> // เข้าใน 3 วัน (ใช้ให้คะแนน)
  today: string
}

/** คืน state ใหม่ (ไม่แก้ของเดิม) กับ key ที่ออกจากแผนเพราะทำเสร็จ/ออกจาก Ready to test */
export function replan(prev: PlanState, input: ReplanInput): { state: PlanState; finished: string[] } {
  const { ready, entered, fresh, today } = input
  const plan: Record<string, PlanItem> = {}
  for (const [k, v] of Object.entries(prev.plan)) plan[k] = { ...v }
  const ticked = { ...prev.ticked }
  const firstRun = prev.plannedOn !== today
  const queue = new Map(ready.filter((i) => i.type !== 'Epic').map((i) => [i.key, i]))
  const featureDays: Record<string, string[]> = {}
  for (const [d, keys] of Object.entries(prev.featureDays ?? {})) if (d >= today) featureDays[d] = [...keys]
  const start = openDays(today, 1, featureDays)[0]

  for (const [key, on] of Object.entries(ticked)) {
    // ออกจาก Ready to test แล้ว หรือ dev ส่งกลับมาใหม่หลังวันที่ติ๊ก
    if (!queue.has(key) || (entered.has(key) && on < today)) delete ticked[key]
  }
  // ใบที่ติ๊กวันนี้ยังอยู่ในคิว (ขีดฆ่า) จนถึงเช้าวันถัดไป
  const finished = Object.keys(plan).filter((k) => !queue.has(k) || (k in ticked && ticked[k] < today))
  for (const k of finished) delete plan[k]

  for (const [key, item] of Object.entries(plan)) {
    if (item.day < start || item.day in featureDays) {
      // จำไว้ว่าใบไหนถูกเลื่อนออกจากวันเทสฟีเจอร์ จะได้คืนที่เดิมถ้ายกเลิก
      featureDays[item.day]?.push(key)
      item.day = openDays(item.day < start ? start : item.day, 1, featureDays)[0]
      item.moved += 1
    }
  }

  const free = (key: string) => !(key in plan) && !(key in ticked)

  // ของด่วนที่เพิ่งเข้าแทรกวันนี้ได้ ที่เหลือรอช่องว่าง
  const jump = new Set<string>()
  for (const [key, i] of queue) {
    const urgent = i.priority === 'Highest' || (i.priority === 'High' && i.type === 'Bug')
    if (urgent && entered.has(key) && free(key)) {
      plan[key] = { day: start, moved: 0 }
      jump.add(key)
    }
  }

  const rank = (a: string, b: string) =>
    Number(jump.has(b)) - Number(jump.has(a)) ||
    plan[b].moved - plan[a].moved ||
    score(queue.get(b)!, fresh, today) - score(queue.get(a)!, fresh, today) ||
    a.localeCompare(b)

  for (let day = start; Object.values(plan).some((v) => v.day >= day); ) {
    const keys = Object.keys(plan).filter((k) => plan[k].day === day).sort(rank)
    const next = openDays(addDays(day, 1), 1, featureDays)[0]
    for (const k of keys.slice(CAPACITY)) plan[k] = { day: next, moved: plan[k].moved + 1 }
    day = next
  }

  const best = [...queue.values()].sort(
    (a, b) => score(b, fresh, today) - score(a, fresh, today) || a.created.localeCompare(b.created)
  )
  for (const day of openDays(today, HORIZON, featureDays)) {
    if (day === today && !firstRun) continue // ไม่เติมงานเพิ่มกลางวัน
    const focus = QA_FOCUS[parseYMD(day).getDay()] ?? []
    while (Object.values(plan).filter((v) => v.day === day).length < CAPACITY) {
      const pool = best.filter((i) => free(i.key) && (ageDays(i, today) <= 30 || i.priority === 'Highest'))
      if (!pool.length) break
      const have = Object.keys(plan).filter((k) => plan[k].day === day && focus.includes(projectOf(k))).length
      const focused = have < SLOTS_FOCUS ? pool.filter((i) => focus.includes(projectOf(i.key))) : []
      plan[(focused[0] ?? pool[0]).key] = { day, moved: 0 }
    }
  }
  const leaveDays = (prev.leaveDays ?? []).filter((d) => d in featureDays)
  const holidayDays = (prev.holidayDays ?? []).filter((d) => d in featureDays)
  return { state: { plan, ticked, plannedOn: today, featureDays, leaveDays, holidayDays }, finished }
}

/** ทดสอบจบแล้ว: ปิด (Done) หรือส่งกลับ (To Do) */
export const isTested = (i: QaIssue): boolean =>
  i.statusCategory === 'done' || ['done', 'to do'].includes(i.status.toLowerCase())

/**
 * เทียบสถานะจริงกับคิว: ใบที่ทดสอบจบแล้วยังอยู่ในคิวของวันนี้และถูกติ๊กให้ · สถานะอื่น (เช่น In Progress = งาน dev) ออกจากคิว
 * checked = สถานะล่าสุดของใบที่สนใจ · prevClosed = ใบที่เคยติ๊กให้ (ถ้ากลับมา Ready to test ต้องเอาติ๊กออก)
 */
export function reconcile(
  prev: PlanState,
  input: ReplanInput,
  checked: QaIssue[],
  prevClosed: string[]
): { state: PlanState; closed: QaIssue[] } {
  const inReady = new Set(input.ready.map((i) => i.key))
  const start = openDays(input.today, 1, prev.featureDays)[0]
  const closed = checked.filter((i) => isTested(i) && !inReady.has(i.key))
  const plan = { ...prev.plan }
  const ticked = { ...prev.ticked }
  for (const key of prevClosed) if (inReady.has(key)) delete ticked[key]
  for (const { key } of closed) {
    plan[key] = { day: start, moved: plan[key]?.moved ?? 0 }
    ticked[key] ??= input.today
  }
  const { state } = replan({ ...prev, plan, ticked }, { ...input, ready: [...input.ready, ...closed] })
  return { state, closed }
}

export type OffKind = 'feature' | 'leave' | 'holiday'

/** กำหนด/ยกเลิกวันที่ไม่รับคิว (เทสฟีเจอร์ / ลางาน / วันหยุด) แล้วขยับเฉพาะคิวของวันที่โดนผลกระทบ */
export function setFeatureDay(
  prev: PlanState,
  day: string,
  on: boolean,
  input: ReplanInput,
  kind: OffKind = 'feature'
): PlanState {
  const featureDays = { ...prev.featureDays }
  const plan = { ...prev.plan }
  if (on) {
    featureDays[day] ??= []
  } else {
    for (const key of featureDays[day] ?? []) {
      if (plan[key]) plan[key] = { day, moved: Math.max(0, plan[key].moved - 1) }
    }
    delete featureDays[day]
  }
  const leaveDays = (prev.leaveDays ?? []).filter((d) => d !== day)
  if (on && kind === 'leave') leaveDays.push(day)
  const holidayDays = (prev.holidayDays ?? []).filter((d) => d !== day)
  if (on && kind === 'holiday') holidayDays.push(day)
  const next: PlanState = { ...prev, plan, featureDays, leaveDays, holidayDays }
  // entered ว่าง: การกดปุ่มไม่ใช่การดึงรอบใหม่ ห้ามแทรกของด่วนซ้ำ
  return replan(next, { ...input, entered: new Set() }).state
}

/** ติ๊ก/เอาติ๊กออก โดยไม่จัดแผนใหม่ — ใบยังอยู่ในคิวของวันนั้นจนเช้าถัดไป */
export function setTick(prev: PlanState, key: string, done: boolean, today: string): PlanState {
  const ticked = { ...prev.ticked }
  if (done) ticked[key] = today
  else delete ticked[key]
  return { ...prev, ticked }
}

export interface QaSnapshot {
  fetchedAt: string
  ready: QaIssue[]
  entered: string[]
  fresh: string[]
  created: QaIssue[]
  mine: QaIssue[]
  mineDone?: QaIssue[] // ตั๋วของเราที่เพิ่งปิดวันนี้
  waiting: QaIssue[]
  yesterday?: { day: string; moved: QaIssue[] } // ใบที่เราย้ายออกจาก Ready to test ในวันทำงานก่อนหน้า
  closed?: QaIssue[] // ใบในคิวที่ออกจาก Ready to test แต่ยังแสดง (ทดสอบจบแล้ว แสดงติ๊กไว้)
  missing?: QaIssue[] // ฟีเจอร์ของ dev ที่ยังไม่มีตั๋วออกแบบหรือเคส
}

export interface QaView {
  state: PlanState
  snapshot: QaSnapshot | null
  baseUrl: string
  error: string | null
  refreshing: boolean
  reports?: import('./qacases.js').CaseReport[]
  runPins?: string[]
  reportsError?: string | null
  dismissed?: string[]
  history?: Record<string, DayLog>
  extras?: ExtraTask[]
  roundsFile?: import('./qarounds.js').RoundsFile | null
  designs?: DesignQueue
  checks?: Checks
  waiting?: Waiting
  others?: string[] // เลขตั๋วที่เป็นงาน QA ของคนอื่น
}

export interface DayLog {
  planned: string[]
  done: string[]
}

export interface QaDetail {
  description: string
  lastComment: string | null
}

// ฟีเจอร์ที่ต้องออกแบบ test case: เพิ่มเข้าแผนสัปดาห์ละ 3 ใบ (จันทร์ พุธ ศุกร์)
export const DESIGN_PER_WEEK = 3
export interface DesignItem {
  issue: QaIssue
  day: string // วันที่อยู่ในแผนตอนนี้
  first: string // วันที่ถูกเพิ่มเข้าแผนครั้งแรก ใช้นับโควตาของสัปดาห์
  moved: number
  done?: string // ไม่อยู่ในรายการ "ยังไม่มี test case" แล้ว
}
export type DesignQueue = Record<string, DesignItem>

/** วันจันทร์ของสัปดาห์นั้น */
export const weekOf = (ymd: string): string => addDays(ymd, -((parseYMD(ymd).getDay() + 6) % 7))

/**
 * เติมฟีเจอร์ของสัปดาห์นี้และสัปดาห์หน้าให้ครบโควตา ของเดิมไม่จัดใหม่ ใบค้างเลื่อนไปวันที่ว่างถัดไป
 * @param missing ฟีเจอร์พร้อมทดสอบที่ยังไม่มี test case ตอนนี้
 */
export function planDesigns(
  prev: DesignQueue,
  missing: QaIssue[],
  dismissed: string[],
  today: string,
  featureDays: Record<string, string[]> = {}
): DesignQueue {
  // งานอัปเวอร์ชัน/ความปลอดภัยไม่ใช่ฟีเจอร์
  const open = new Map(missing.filter((i) => !dismissed.includes(i.key) && !/^\s*\[Security\]/i.test(i.summary)).map((i) => [i.key, i]))
  const start = openDays(today, 1, featureDays)[0]
  const out: DesignQueue = {}
  for (const [key, old] of Object.entries(prev)) {
    if (dismissed.includes(key)) continue // กด "ไม่ต้องมี" = เอาออก แล้วเติมใบใหม่แทน
    const item = { ...old }
    const issue = open.get(key)
    if (!issue) {
      item.done ??= today
      if (item.done < addDays(today, -30)) continue
    } else {
      item.issue = issue
      delete item.done
      if (item.day < start || item.day in featureDays) {
        item.day = openDays(item.day < start ? start : item.day, 1, featureDays)[0]
        item.moved += 1
      }
    }
    out[key] = item
  }

  for (const week of [weekOf(start), addDays(weekOf(start), 7)]) {
    // จันทร์ พุธ ศุกร์ ก่อน · วันหยุด/ลา ใช้วันที่เหลือของสัปดาห์
    const slots = [0, 2, 4, 1, 3]
      .map((n) => addDays(week, n))
      .filter((d) => d >= start && !(d in featureDays) && workdays(d, 1)[0] === d)
    if (!slots.length) continue
    let have = Object.values(out).filter((v) => weekOf(v.first) === week).length
    for (; have < DESIGN_PER_WEEK; have++) {
      const load = (d: string) => Object.values(out).filter((v) => v.day === d).length
      const day = slots.reduce((best, d) => (load(d) < load(best) ? d : best))
      const focus = QA_FOCUS[parseYMD(day).getDay()] ?? []
      const rank = (i: QaIssue) =>
        (i.type === 'Story' ? 10_000 : 0) + (focus.includes(projectOf(i.key)) ? 1000 : 0) + score(i, new Set(), today)
      const next = [...open.values()]
        .filter((i) => !(i.key in out))
        .sort((a, b) => rank(b) - rank(a) || b.created.localeCompare(a.created))[0]
      if (!next) break
      out[next.key] = { issue: next, day, first: day, moved: 0 }
    }
  }
  return out
}

// ติ๊ก "เสร็จแล้ว" ของรายการนอกคิวเทส: key หรือ design:key → เวลาที่ติ๊ก (คิวเทสใช้ PlanState.ticked)
export type Checks = Record<string, string>

/** งานนอกคิว: ใบที่ติ๊กวันนี้ยังอยู่ (ขีดฆ่า) วันถัดไปซ่อน · ตั๋วถูกอัปเดตหลังติ๊ก = กลับมาเป็นงานค้าง */
export function applyChecks(issues: QaIssue[], checks: Checks, today: string): { issues: QaIssue[]; checked: Checks } {
  const checked: Checks = {}
  const visible = issues.filter((i) => {
    const at = checks[i.key]
    if (!at || Date.parse(i.updated) > Date.parse(at)) return true
    if (localYMD(new Date(at)) !== today) return false
    checked[i.key] = at
    return true
  })
  return { issues: visible, checked }
}

/** ตามแล้ว ยังรอทีม (Dev, BA, ...): บันทึกในแอปเท่านั้น ใบพวกนี้ไม่เข้าคิว ต้องตามทุกวันจนจบ */
export interface WaitingItem {
  issue: QaIssue
  note: string
  since: string // ISO เวลาที่กด
  team?: string
  follows?: { day: string; note: string }[] // วันที่ตามแล้ว เก่าไปใหม่
}
export type Waiting = Record<string, WaitingItem>

export const waitingDays = (since: string, today: string): number =>
  Math.max(0, Math.round((parseYMD(today).getTime() - parseYMD(localYMD(new Date(since))).getTime()) / 864e5))

export const WAIT_TEAMS = ['Dev', 'BA', 'PM', 'อื่น ๆ']

/** ประวัติการตาม: รายการเก่าที่ยังไม่มีประวัติ นับวันที่กดรอเป็นการตามครั้งแรก */
export const followsOf = (w: WaitingItem): { day: string; note: string }[] =>
  w.follows ?? [{ day: localYMD(new Date(w.since)), note: '' }]

export const followedOn = (w: WaitingItem, day: string) => followsOf(w).find((f) => f.day === day)

/** จดว่าตามแล้ว (หรือยกเลิก) ของวันนั้น */
export function setFollow(w: WaitingItem, day: string, on: boolean, note = ''): WaitingItem {
  const rest = followsOf(w).filter((f) => f.day !== day)
  return { ...w, follows: on ? [...rest, { day, note: note.trim() }].slice(-30) : rest }
}

/** จบการรอ: ปิดแล้ว หรือสถานะเพิ่งถูกเปลี่ยนเป็น Done / To Do (ใบที่เป็น To Do อยู่แล้วตอนกด ยังรอต่อ) */
export const waitFinished = (before: QaIssue, now: QaIssue): boolean =>
  now.statusCategory === 'done' || (isTested(now) && now.status.toLowerCase() !== before.status.toLowerCase())

