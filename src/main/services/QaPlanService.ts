import { app, BrowserWindow, Notification, powerMonitor } from 'electron'
import Store from 'electron-store'
import { randomUUID } from 'crypto'
import { existsSync, readFileSync, readdirSync } from 'fs'
import { join } from 'path'
import type { ConfigStore } from './ConfigStore.js'
import type { JiraClient } from './JiraClient.js'
import { IpcChannel } from '../../shared/types/ipc.js'
import { QA_PROJECTS, REPORT_MAX_DAYS, daysBetween, reportRanges, localYMD, nextDay, applyExtra, openDays, prevWorkday, reconcile, setFeatureDay, setTick, followedOn, setFollow, waitFinished, planDesigns } from '../../shared/qaplan.js'
import type { DayLog, Waiting, DesignQueue, ExtraAction, ExtraTask, PlanState, QaIssue, QaDetail, QaPast, QaReport, QaSnapshot, QaView } from '../../shared/qaplan.js'
import { REPORTS_SITE, countCases, isTableTicket, isOthersReport, otherQaKeys, missingDesign, recentSince, parseHub, pinRuns, ticketKeys } from '../../shared/qacases.js'
import type { CaseReport } from '../../shared/qacases.js'
import type { RoundsFile } from '../../shared/qarounds.js'

const REFRESH_AT = { hour: 8, minute: 30 }
const CHECK_EVERY_MS = 5 * 60_000

interface Schema {
  state?: PlanState
  snapshot?: QaSnapshot
  runs?: Record<string, string>
  reports?: CaseReport[]
  runPins?: string[]
  designs?: DesignQueue
  checks?: Record<string, string>
  waiting?: Waiting
  others?: string[]
  dismissed?: string[]
  history?: Record<string, DayLog> // คิวของแต่ละวันและใบที่ติ๊ก
  extras?: ExtraTask[] // งานอื่น ๆ ที่พิมพ์เอง
}

export class QaPlanService {
  private store = new Store<Schema>({ name: 'qaplan' })
  private running: Promise<QaView> | null = null
  private error: string | null = null
  private reportsError: string | null = null

  constructor(private configStore: ConfigStore, private jiraClient: JiraClient) {
    this.importScriptState()
  }

  /** เช็คตอนเปิดแอป ตอนเครื่องตื่น และทุก 5 นาที — ครอบกรณีปิดฝาเครื่องหรือเน็ตล่มตอน 08:30 */
  start(): void {
    const check = () => {
      if (this.isStale()) this.refresh().catch((e: Error) => console.error('[QaPlan]', e.message))
    }
    check()
    setInterval(check, CHECK_EVERY_MS)
    powerMonitor.on('resume', check)
  }

  private isStale(now = new Date()): boolean {
    const fetched = this.store.get('snapshot')?.fetchedAt
    if (!fetched || !this.store.get('others') || !this.store.get('reports')?.some((r) => r.ticket !== undefined) || !this.store.get('snapshot')?.yesterday) return true
    const last = new Date(fetched)
    if (localYMD(last) !== localYMD(now)) return true
    const due = new Date(now)
    due.setHours(REFRESH_AT.hour, REFRESH_AT.minute, 0, 0)
    return now >= due && last < due
  }

  // รอบทดสอบที่เขียนมือ (ถ้ามี) อยู่นอก repo เพราะมีชื่อบัญชีทดสอบ
  private roundsFile(): RoundsFile | null {
    const file = join(app.getPath('userData'), 'rounds.json')
    if (!existsSync(file)) return null
    try {
      const data = JSON.parse(readFileSync(file, 'utf8')) as RoundsFile
      return Array.isArray(data.rounds) && data.rounds.every((r) => Array.isArray(r.keys)) ? data : null
    } catch {
      return null
    }
  }

  // ฟีเจอร์ที่ต้องออกแบบ test case ในแผน (เรียกซ้ำได้ ของเดิมไม่ขยับ)
  private designs(): DesignQueue {
    const prev = this.store.get('designs') ?? {}
    const checks = this.store.get('checks') ?? {}
    const missing = this.store.get('snapshot')?.missing?.filter((i) => !checks[`design:${i.key}`])
    if (!missing) return prev
    const next = planDesigns(prev, missing, [...(this.store.get('dismissed') ?? []), ...Object.keys(this.store.get('waiting') ?? {}), ...(this.store.get('others') ?? [])], localYMD(new Date()), this.store.get('state')?.featureDays)
    if (JSON.stringify(next) !== JSON.stringify(prev)) this.store.set('designs', next)
    return next
  }

  view(): QaView {
    return {
      state: this.store.get('state') ?? { plan: {}, ticked: {} },
      snapshot: this.store.get('snapshot') ?? null,
      baseUrl: this.jira()?.baseUrl ?? '',
      error: this.error,
      refreshing: this.running !== null,
      reports: this.store.get('reports') ?? [],
      runPins: this.store.get('runPins') ?? [],
      roundsFile: this.roundsFile(),
      designs: this.designs(),
      checks: this.store.get('checks') ?? {},
      waiting: this.store.get('waiting') ?? {},
      others: this.store.get('others') ?? [],
      reportsError: this.reportsError,
      dismissed: this.store.get('dismissed') ?? [],
      history: this.store.get('history') ?? {},
      extras: this.store.get('extras') ?? [],
    }
  }

  refresh(): Promise<QaView> {
    this.running ??= this.pull().finally(() => {
      this.running = null
      this.broadcast()
    })
    // view() หลัง finally เพื่อให้ refreshing = false
    return this.running.then(() => this.view())
  }

  tick(key: string, done: boolean): QaView {
    // รายการนอกคิวเทส (งานนอกคิว, ออกแบบ test case) เก็บแยก การจัดแผนใหม่จะได้ไม่ลบทิ้ง
    if (!this.store.get('snapshot')?.ready.some((i) => i.key === key)) {
      const checks = { ...this.store.get('checks') }
      if (done) checks[key] = new Date().toISOString()
      else delete checks[key]
      this.store.set('checks', checks)
      return this.view()
    }
    const state = this.store.get('state') ?? { plan: {}, ticked: {} }
    const today = localYMD(new Date())
    this.store.set('state', setTick(state, key, done, today))
    this.log(today, (d) => ({ ...d, done: done ? [...new Set([...d.done, key])] : d.done.filter((k) => k !== key) }))
    return this.view()
  }

  /** "รอทีม": note = null คือเลิกรอ เอากลับเข้าคิว */
  wait(key: string, note: string | null, team = 'Dev'): QaView {
    const waiting = { ...this.store.get('waiting') }
    const state = this.store.get('state') ?? { plan: {}, ticked: {} }
    const snap = this.store.get('snapshot')
    if (note === null) {
      delete waiting[key]
      if (snap?.ready.some((i) => i.key === key && i.type !== 'Epic')) {
        state.plan[key] = { day: openDays(localYMD(new Date()), 1, state.featureDays)[0], moved: 0 }
      }
    } else {
      const issue =
        [...(snap?.ready ?? []), ...(snap?.mine ?? []), ...(snap?.missing ?? [])].find((i) => i.key === key) ??
        this.store.get('designs')?.[key]?.issue ??
        waiting[key]?.issue
      if (!issue) return this.view()
      const item = { ...waiting[key], issue, note: note.trim(), team, since: waiting[key]?.since ?? new Date().toISOString() }
      // กดรอ = ตามของวันนี้แล้ว
      waiting[key] = setFollow({ ...item, follows: waiting[key]?.follows ?? [] }, localYMD(new Date()), true, note)
      delete state.plan[key]
      delete state.ticked[key]
    }
    this.store.set('waiting', waiting)
    this.store.set('state', state)
    this.broadcast()
    return this.view()
  }

  follow(key: string, on: boolean, note?: string): QaView {
    const waiting = { ...this.store.get('waiting') }
    if (waiting[key]) {
      waiting[key] = setFollow(waiting[key], localYMD(new Date()), on, note)
      this.store.set('waiting', waiting)
      this.broadcast()
    }
    return this.view()
  }

  /** ใบที่รอทีม: ดึงสถานะล่าสุด ใบที่จบแล้ว (Done / To Do) เอาออก */
  private async refreshWaiting(jira: { baseUrl: string; email: string }): Promise<void> {
    const keys = Object.keys(this.store.get('waiting') ?? {})
    if (!keys.length) return
    const found = await this.jiraClient.search(`key in (${keys.join(',')})`, jira.baseUrl, jira.email)
    const waiting = { ...this.store.get('waiting') } // อ่านใหม่หลังดึง จะได้ไม่ทับที่เพิ่งกด
    for (const issue of found) {
      if (!waiting[issue.key]) continue
      if (waitFinished(waiting[issue.key].issue, issue)) delete waiting[issue.key]
      else waiting[issue.key] = { ...waiting[issue.key], issue }
    }
    this.store.set('waiting', waiting)
  }

  private notWaiting(issues: QaIssue[]): QaIssue[] {
    const waiting = this.store.get('waiting') ?? {}
    const others = new Set(this.store.get('others'))
    return issues.filter((i) => !waiting[i.key] && !others.has(i.key))
  }

  private ticked(r: CaseReport, today: string): boolean {
    const at = this.store.get('checks')?.[`report:${r.url}`]
    return !!at && localYMD(new Date(at)) !== today && r.updated <= localYMD(new Date(at))
  }

  /** ดูย้อนหลัง: ใบที่เราย้ายออกจาก Ready to test ในวันที่เลือก */
  async past(day: string): Promise<QaPast> {
    const jira = this.jira()
    if (!jira) throw new Error('ยังไม่ได้ตั้งค่า Jira')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= localYMD(new Date())) throw new Error('เลือกได้เฉพาะวันที่ผ่านมาแล้ว')
    return { day, moved: await this.jiraClient.search(this.movedJql(day), jira.baseUrl, jira.email) }
  }

  /** รายงาน: ใบที่เราย้ายออกจาก Ready to test ทีละวัน + บั๊กที่เราเปิด + งานอื่นที่จดไว้ ในช่วง from..to */
  async report(from: string, to: string): Promise<QaReport> {
    const jira = this.jira()
    if (!jira) throw new Error('ยังไม่ได้ตั้งค่า Jira')
    const ymd = /^\d{4}-\d{2}-\d{2}$/
    if (!ymd.test(from) || !ymd.test(to) || from > to) throw new Error('ช่วงวันที่ไม่ถูกต้อง')
    const today = localYMD(new Date())
    if (to > today) to = today
    if (daysBetween(from, to).length > REPORT_MAX_DAYS) throw new Error(`เลือกได้ไม่เกิน ${REPORT_MAX_DAYS} วัน`)
    const ranges = reportRanges(from, to)
    const parts: QaReport['parts'] = []
    for (let n = 0; n < ranges.length; n += 5) {
      const chunk = ranges.slice(n, n + 5)
      const moved = await Promise.all(chunk.map((r) => this.jiraClient.search(this.movedJql(r.from, r.to), jira.baseUrl, jira.email)))
      chunk.forEach((r, k) => parts.push({ ...r, moved: moved[k] }))
    }
    const bugs = await this.jiraClient.search(
      `project in (${Object.keys(QA_PROJECTS).join(',')}) AND reporter = currentUser() AND issuetype = Bug AND created >= "${from}" AND created < "${nextDay(to)}" ORDER BY created ASC`,
      jira.baseUrl,
      jira.email
    )
    const extras = (this.store.get('extras') ?? []).filter((t) => t.day >= from && t.day <= to)
    return { from, to, parts, bugs, extras }
  }

  private mineJql(): string {
    return `project in (${Object.keys(QA_PROJECTS).join(',')}) AND assignee = currentUser() AND statusCategory != Done ORDER BY priority DESC, updated DESC`
  }

  private mineDoneJql(): string {
    return `project in (${Object.keys(QA_PROJECTS).join(',')}) AND assignee = currentUser() AND status changed TO Done AFTER startOfDay()`
  }

  private movedJql(day: string, until = day): string {
    return `project in (${Object.keys(QA_PROJECTS).join(',')}) AND status changed FROM "Ready to test" BY currentUser() DURING ("${day}", "${nextDay(until)}")`
  }

  /** ปุ่ม "อัปเดตสถานะงาน": ถามเฉพาะใบในคิววันนี้ ไม่ต้องดึงใหม่ทั้งหมด */
  async syncStatus(): Promise<QaView> {
    const jira = this.jira()
    const snap = this.store.get('snapshot')
    const today = localYMD(new Date())
    // ยังไม่เคยอัปเดตวันนี้ → ต้องดึงทั้งรอบ ไม่งั้นจะจัดคิวจากข้อมูลเก่า
    if (!jira || !snap || this.store.get('state')?.plannedOn !== today) return this.refresh()
    try {
      // งานนอกคิว: ดึงใหม่ด้วย จะได้เห็น task ที่เพิ่งเพิ่มและที่เพิ่งปิด
      const [mine, mineDone, checked] = await Promise.all([
        this.jiraClient.search(this.mineJql(), jira.baseUrl, jira.email),
        this.jiraClient.search(this.mineDoneJql(), jira.baseUrl, jira.email),
        this.checkStatus(today, jira),
      ])
      const isReady = (i: QaIssue) => i.status.toLowerCase() === 'ready to test'
      const touched = new Set(checked.map((i) => i.key))
      const ready = [...snap.ready.filter((i) => !touched.has(i.key)), ...checked.filter(isReady)]
      const state = this.store.get('state')!
      const result = reconcile(
        state,
        { ready: this.notWaiting(ready), entered: new Set(), fresh: new Set(snap.fresh), today },
        checked,
        this.closedToday(today)
      )
      this.store.set('state', result.state)
      this.store.set('snapshot', { ...snap, ready, closed: result.closed, mine, mineDone })
      this.logDone(today, result.closed)
      await this.refreshWaiting(jira)
      // ตั๋วของตารางที่เพิ่งสร้าง
      const reports = this.store.get('reports') ?? []
      // และชุดในหัวข้อ "รันเคสจากรายงาน" เพื่อให้สถานะกับผู้รับผิดชอบเป็นปัจจุบัน
      const pins = this.store.get('runPins') ?? []
      await this.linkTickets(reports.filter((r) => r.ticket === '' || pins.includes(r.url)))
      this.store.set('reports', reports)
      this.error = null
    } catch (e) {
      this.error = (e as Error).message
    }
    return this.view()
  }

  /** สถานะล่าสุดของคิววันนี้ + ใบที่หลุดออกจากคิวไปแล้วในวันนี้ */
  private async checkStatus(today: string, jira: { baseUrl: string; email: string }): Promise<QaIssue[]> {
    const state = this.store.get('state') ?? { plan: {}, ticked: {} }
    const start = openDays(today, 1, state.featureDays)[0]
    const keys = new Set([
      ...Object.keys(state.plan).filter((k) => state.plan[k].day <= start),
      ...(this.store.get('history')?.[today]?.planned ?? []),
      ...this.closedToday(today),
    ])
    if (!keys.size) return []
    return this.jiraClient.search(`key in (${[...keys].join(',')})`, jira.baseUrl, jira.email)
  }

  private closedToday(today: string): string[] {
    const snap = this.store.get('snapshot')
    if (!snap || localYMD(new Date(snap.fetchedAt)) !== today) return []
    return snap.closed?.map((i) => i.key) ?? []
  }

  private logDone(today: string, closed: QaIssue[]): void {
    if (!closed.length) return
    this.log(today, (d) => ({ ...d, done: [...new Set([...d.done, ...closed.map((i) => i.key)])] }))
  }

  extra(action: ExtraAction): QaView {
    const list = this.store.get('extras') ?? []
    this.store.set('extras', applyExtra(list, action, localYMD(new Date()), randomUUID()))
    return this.view()
  }

  private log(day: string, change: (d: DayLog) => DayLog): void {
    const history = this.store.get('history') ?? {}
    history[day] = change(history[day] ?? { planned: [], done: [] })
    this.store.set('history', Object.fromEntries(Object.entries(history).sort().slice(-30)))
  }

  featureDay(day: string, on: boolean, leave = false): QaView {
    const snap = this.store.get('snapshot')
    const today = localYMD(new Date())
    if (snap && /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today) {
      const state = this.store.get('state') ?? { plan: {}, ticked: {} }
      this.store.set(
        'state',
        setFeatureDay(state, day, on, { ready: this.notWaiting(snap.ready), entered: new Set(), fresh: new Set(snap.fresh), today }, leave)
      )
    }
    return this.view()
  }

  /** ซ่อนเรื่องที่ไม่ต้องมี test case ออกจากรายการเตือน */
  dismiss(key: string): QaView {
    this.store.set('dismissed', [...new Set([...(this.store.get('dismissed') ?? []), key])])
    const snap = this.store.get('snapshot')
    if (snap) this.store.set('snapshot', { ...snap, missing: snap.missing?.filter((i) => i.key !== key) })
    return this.view()
  }

  detail(key: string): Promise<QaDetail> {
    const jira = this.jira()
    if (!jira) throw new Error('ยังไม่ได้ตั้งค่า Jira')
    return this.jiraClient.getDetail(key, jira.baseUrl, jira.email)
  }

  private jira(): { baseUrl: string; email: string } | null {
    const g = this.configStore.getGlobalJira()
    if (!g?.site || !g.email) return null
    const baseUrl = g.site.startsWith('http') ? g.site.replace(/\/$/, '') : `https://${g.site}.atlassian.net`
    return { baseUrl, email: g.email }
  }

  /** ผลรันจากเว็บรายงาน — ล่มได้โดยไม่กระทบแผน Jira (เก็บของรอบก่อนไว้) */
  private async pullReports(today: string): Promise<void> {
    try {
      const get = async (url: string) => {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) })
        if (!res.ok) throw new Error(`เว็บรายงานตอบ ${res.status}`)
        return res.text()
      }
      const rows = parseHub(await get(`${REPORTS_SITE}index.html`))
      if (!rows.length) throw new Error('อ่านรายการรายงานจากหน้า hub ไม่ได้')
      const old = new Map((this.store.get('reports') ?? []).map((r) => [r.url, r]))
      const out: CaseReport[] = []
      let failed = 0
      for (let n = 0; n < rows.length; n += 6) {
        await Promise.all(
          rows.slice(n, n + 6).map(async ({ hubKeys, ...row }) => {
            try {
              const html = await get(row.url)
              const counts = countCases(html)
              const project = row.url.slice(REPORTS_SITE.length).split('/')[1] ?? ''
              const keys = [...new Set([...hubKeys, ...ticketKeys(html)])]
              if (counts) out.push({ ...row, project, ...counts, keys })
            } catch {
              failed++
              const prev = old.get(row.url)
              if (prev) out.push(prev)
            }
          })
        )
      }
      out.sort((a, b) => b.updated.localeCompare(a.updated))
      this.store.set('reports', out)
      // ชุดที่ติ๊กว่าทำแล้วเมื่อวันก่อน ไม่ต้องจองช่องอีก
      const me = this.store.get('snapshot')?.mine[0]?.assignee
      const open = out.filter((r) => !this.ticked(r, today) && !isOthersReport(r, me))
      const pins = pinRuns(this.store.get('runPins') ?? [], open, today)
      this.store.set('runPins', pins)
      const since = recentSince(today)
      await this.linkTickets(out.filter((r) => r.updated >= since || pins.includes(r.url)))
      this.store.set('reports', out)
      this.reportsError = failed ? `เปิดรายงานไม่ได้ ${failed} ชุด ใช้ตัวเลขรอบก่อน` : null
    } catch (e) {
      this.reportsError = (e as Error).message
    }
  }

  /** หาตั๋ว [QA] ที่แนบลิงก์ตารางไว้ */
  private async linkTickets(reports: CaseReport[]): Promise<void> {
    const jira = this.jira()
    if (!jira) return
    for (const r of reports) {
      const name = r.url.split('/').at(-1)!.replace(/\.html.*$/, '')
      try {
        const found = await this.jiraClient.search(
          `project in (${Object.keys(QA_PROJECTS).join(',')}) AND text ~ "\\"${name}\\""`,
          jira.baseUrl,
          jira.email
        )
        const ticket = found.find(isTableTicket)
        r.ticket = ticket?.key ?? ''
        r.ticketStatus = ticket?.status
        r.ticketAssignee = ticket?.assignee
      } catch (e) {
        console.error('[QaPlan] ticket lookup:', (e as Error).message) // ไม่รู้ ดีกว่าบอกผิดว่าไม่มี
      }
    }
  }

  /** เลขตั๋วที่มีเคสเขียนแล้ว: รายงานบนเว็บ + case doc ใน ~/Documents/rf */
  private writtenKeys(): Set<string> {
    const keys = new Set((this.store.get('reports') ?? []).flatMap((r) => r.keys ?? []))
    for (const name of Object.values(QA_PROJECTS)) {
      const dir = name === 'seminar-registration' ? 'seminar-registration-system' : name
      for (const sub of ['docs/test-artifacts/case', '_bmad-output/test-artifacts/case']) {
        const root = join(app.getPath('home'), 'Documents/rf', dir, sub)
        try {
          for (const file of readdirSync(root, { recursive: true, encoding: 'utf-8' })) {
            if (file.endsWith('.md')) ticketKeys(readFileSync(join(root, file), 'utf-8')).forEach((k) => keys.add(k))
          }
        } catch {
          // โปรเจกต์นี้ไม่มีโฟลเดอร์ case ตรงตำแหน่งนี้
        }
      }
    }
    return keys
  }

  private async pull(): Promise<QaView> {
    try {
      const jira = this.jira()
      if (!jira) throw new Error('ยังไม่ได้ตั้งค่า Jira ใน Settings')
      const now = new Date()
      const today = localYMD(now)
      const runs = this.store.get('runs') ?? {}
      const prevDay = Object.keys(runs).filter((d) => d < today).sort().at(-1)
      const since = prevDay ? new Date(runs[prevDay]) : new Date(now.getTime() - 864e5)
      const hours = Math.floor((now.getTime() - since.getTime()) / 36e5) + 1

      const all = `project in (${Object.keys(QA_PROJECTS).join(',')})`
      const rtt = 'status = "Ready to test"'
      const q = (jql: string) => this.jiraClient.search(jql, jira.baseUrl, jira.email)
      const changed = (window: string) => q(`${all} AND ${rtt} AND status changed TO "Ready to test" AFTER ${window}`)
      const tc = ['test case', 'testcase', 'เทสเคส', 'เคสทดสอบ'].map((w) => `summary ~ "${w}"`).join(' OR ')
      const reportsDone = this.pullReports(today)
      const mineDone = q(this.mineDoneJql())
      const last = prevWorkday(today)
      const moved = q(this.movedJql(last))
      const [ready, entered, fresh, created, mine, waiting, features, designTickets] = await Promise.all([
        q(`${all} AND ${rtt}`),
        changed(`-${hours}h`),
        changed('-3d'),
        q(`${all} AND created >= -3d ORDER BY created DESC`),
        q(this.mineJql()),
        q(`${all} AND status in (BLOCKED, "Need Advise", "In Review") ORDER BY priority DESC, updated DESC`),
        q(`${all} AND issuetype in (Story, Task) AND ${rtt} AND updated >= -30d`),
        q(`${all} AND (${tc} OR labels = qa-test-design)`),
      ])
      await reportsDone
      const theirs = await q(`${all} AND statusCategory != Done AND assignee is not EMPTY AND assignee != currentUser() AND (summary ~ "QA" OR ${tc} OR labels = qa-test-design)`)
      this.store.set('others', otherQaKeys(theirs))
      // ชื่อเราเพิ่งรู้หลังดึงตั๋ว: จัดชุดรันเคสใหม่โดยไม่ให้ของคนอื่นจองช่อง
      const me = mine[0]?.assignee
      const reports = this.store.get('reports') ?? []
      const ownPins = (this.store.get('runPins') ?? []).filter((u) => !reports.some((r) => r.url === u && isOthersReport(r, me)))
      this.store.set('runPins', pinRuns(ownPins, reports.filter((r) => !isOthersReport(r, me) && !this.ticked(r, today)), today))
      const yesterday = { day: last, moved: await moved }

      const snapshot: QaSnapshot = {
        fetchedAt: now.toISOString(),
        ready,
        entered: entered.map((i) => i.key),
        fresh: fresh.map((i) => i.key),
        created,
        mine,
        waiting,
        yesterday,
        missing: missingDesign(features, designTickets, this.store.get('dismissed') ?? [], this.writtenKeys()),
      }
      const checked = await this.checkStatus(today, jira)
      await this.refreshWaiting(jira)
      // อ่าน state หลังดึงเสร็จ เพื่อไม่ทับการติ๊กระหว่างรอ
      const prev = this.store.get('state') ?? { plan: {}, ticked: {} }
      const { state, closed } = reconcile(
        prev,
        { ready: this.notWaiting(ready), entered: new Set(snapshot.entered), fresh: new Set(snapshot.fresh), today },
        checked,
        this.closedToday(today)
      )
      snapshot.closed = closed
      snapshot.mineDone = await mineDone
      const firstToday = !runs[today]
      runs[today] = now.toISOString()
      this.store.set('state', state)
      this.store.set('snapshot', snapshot)
      this.logDone(today, closed)
      // คิวของวันนี้: จดครั้งแรกของวัน ไว้ดูย้อนหลังในแท็บเมื่อวาน
      const queue = Object.keys(state.plan).filter((k) => state.plan[k].day === today)
      if (queue.length) this.log(today, (d) => ({ ...d, planned: d.planned.length ? d.planned : queue }))
      this.store.set('runs', Object.fromEntries(Object.entries(runs).sort().slice(-30)))
      this.error = null
      if (firstToday) this.notify(state, today)
    } catch (e) {
      this.error = (e as Error).message
    }
    return this.view()
  }

  private notify(state: PlanState, today: string): void {
    if (state.leaveDays?.includes(today)) return // ลางาน ไม่ต้องเตือน
    const day = openDays(today, 1, state.featureDays)[0]
    const n = Object.values(state.plan).filter((v) => v.day === day).length
    const chase = Object.values(this.store.get('waiting') ?? {}).filter((w) => !followedOn(w, today)).length
    const body =
      (state.featureDays?.[today] ? 'วันนี้เทสฟีเจอร์ทั้งวัน' : `อัปเดตแผนแล้ว คิว ${n} ใบ`) + (chase ? ` · ต้องตาม ${chase} ใบ` : '')
    new Notification({ title: 'QA วันนี้', body }).show()
  }

  private broadcast(): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) win.webContents.send(IpcChannel.QA_PLAN_UPDATED as string)
    }
  }

  /** ครั้งแรก: รับแผนที่สคริปต์ daily_qa_plan.py วางไว้แล้ว จะได้ไม่จัดใหม่ทั้งหมด */
  private importScriptState(): void {
    if (this.store.get('state')) return
    const file = join(app.getPath('documents'), 'other/qa-daily-plan/.state.json')
    if (!existsSync(file)) return
    try {
      const old = JSON.parse(readFileSync(file, 'utf-8'))
      if (!old.plan) return
      this.store.set('state', { plan: old.plan, ticked: old.ticked ?? {}, plannedOn: old.planned_on })
      this.store.set('runs', old.runs ?? {})
    } catch (e) {
      console.error('[QaPlan] import failed:', (e as Error).message)
    }
  }
}
