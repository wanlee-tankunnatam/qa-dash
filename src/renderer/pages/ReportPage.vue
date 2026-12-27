<template>
  <div class="flex flex-col h-full bg-slate-50">
    <div class="bg-white border-b border-slate-200">
      <div class="flex items-center justify-between px-6 pt-4 pb-2">
        <div>
          <h1 class="text-base font-semibold text-slate-800">รายงาน</h1>
          <p class="text-xs text-slate-400">งานที่คุณทำไปแล้ว · จาก Jira (ใบที่คุณย้ายออกจาก Ready to test, บั๊กที่คุณเปิด) และงานอื่นที่จดไว้ในหน้า QA วันนี้</p>
        </div>
        <button
          class="text-sm font-semibold px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50"
          :disabled="!report || loading"
          @click="copy"
        >คัดลอกสรุป</button>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 px-6 pb-3 text-xs">
        <button
          v-for="r in ranges"
          :key="r.label"
          class="rounded-full border px-3 py-1"
          :class="from === r.from && to === r.to ? 'border-indigo-400 bg-indigo-50 text-indigo-700 font-semibold' : 'border-slate-200 text-slate-600 hover:bg-slate-50'"
          @click="pick(r.from, r.to)"
        >{{ r.label }}</button>
        <span class="text-slate-400 pl-2">ตั้งแต่</span>
        <input v-model="from" type="date" class="border border-slate-200 rounded px-2 py-1" :max="today" @change="load" />
        <span class="text-slate-400">ถึง</span>
        <input v-model="to" type="date" class="border border-slate-200 rounded px-2 py-1" :max="today" @change="load" />
      </div>
      <div class="flex gap-1 px-6 overflow-x-auto" role="tablist" aria-label="โปรเจกต์">
        <button
          v-for="t in tabs"
          :key="t.id"
          role="tab"
          :aria-selected="proj === t.id"
          class="whitespace-nowrap border-b-2 px-3 py-2 text-sm"
          :class="proj === t.id ? 'border-indigo-600 text-indigo-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-800'"
          @click="proj = t.id"
        >{{ t.name }}</button>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-6 py-4 space-y-4">
      <p v-if="error" class="text-xs rounded-lg bg-rose-50 text-rose-700 px-3 py-2">{{ error }}</p>
      <p v-if="loading" class="text-xs text-slate-400">กำลังดึงจาก Jira… (ช่วงยาวใช้เวลาสักครู่)</p>

      <template v-if="report && !loading">
        <div class="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div v-for="c in cards" :key="c.label" class="bg-white border border-slate-200 rounded-lg px-3 py-2">
            <p class="text-[11px] text-slate-500">{{ c.label }}</p>
            <p class="text-xl font-bold" :class="c.cls">{{ c.n }}</p>
          </div>
        </div>

        <section v-if="!proj" class="space-y-1.5">
          <h2 class="text-sm font-semibold text-slate-700">แยกรายโปรเจกต์</h2>
          <p v-if="!byProject.length" class="text-xs text-slate-400 py-2">ไม่มีรายการ</p>
          <table v-else class="w-full text-sm bg-white border border-slate-200 rounded-lg overflow-hidden">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="text-left font-medium px-3 py-2">โปรเจกต์</th>
                <th class="text-right font-medium px-3 py-2">ทดสอบ</th>
                <th class="text-right font-medium px-3 py-2">ผ่าน (Done)</th>
                <th class="text-right font-medium px-3 py-2">ตีกลับ</th>
                <th class="text-right font-medium px-3 py-2">เปิดบั๊ก</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="r in byProject" :key="r.id" class="cursor-pointer hover:bg-slate-50" @click="proj = r.id">
                <td class="px-3 py-2"><span class="text-xs font-semibold rounded px-1.5 py-0.5" :class="PROJECT_COLOR[r.id]">{{ r.name }}</span></td>
                <td class="px-3 py-2 text-right font-semibold text-slate-800">{{ r.moved }}</td>
                <td class="px-3 py-2 text-right text-emerald-600">{{ r.done }}</td>
                <td class="px-3 py-2 text-right text-rose-600">{{ r.back }}</td>
                <td class="px-3 py-2 text-right text-amber-600">{{ r.bugs }}</td>
              </tr>
            </tbody>
          </table>
          <p class="text-[11px] text-slate-400">กดที่แถวเพื่อดูรายละเอียดของโปรเจกต์นั้น</p>
        </section>

        <section v-if="proj" class="space-y-1.5">
          <h2 class="text-sm font-semibold text-slate-700">แยกตาม Epic</h2>
          <p v-if="!byEpic.length" class="text-xs text-slate-400 py-2">ไม่มีรายการ</p>
          <table v-else class="w-full text-sm bg-white border border-slate-200 rounded-lg overflow-hidden">
            <thead class="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th class="text-left font-medium px-3 py-2">Epic / ตั๋วแม่</th>
                <th class="text-right font-medium px-3 py-2 w-20">ทดสอบ</th>
                <th class="text-right font-medium px-3 py-2 w-24">ผ่าน (Done)</th>
                <th class="text-right font-medium px-3 py-2 w-20">ตีกลับ</th>
                <th class="text-right font-medium px-3 py-2 w-20">เปิดบั๊ก</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr v-for="e in byEpic" :key="e.key">
                <td class="px-3 py-2">
                  <button v-if="e.key" class="font-mono text-xs text-indigo-600 hover:underline mr-2" @click="openIssue(e.key)">{{ e.key }}</button>
                  <span class="select-text" :class="e.key ? 'text-slate-700' : 'text-slate-400'">{{ e.name }}</span>
                </td>
                <td class="px-3 py-2 text-right font-semibold text-slate-800">{{ e.moved }}</td>
                <td class="px-3 py-2 text-right text-emerald-600">{{ e.done }}</td>
                <td class="px-3 py-2 text-right text-rose-600">{{ e.back }}</td>
                <td class="px-3 py-2 text-right text-amber-600">{{ e.bugs }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="space-y-1.5">
          <h2 class="text-sm font-semibold text-emerald-700">✓ ทดสอบผ่าน (Done) · {{ done.length }} ใบ</h2>
          <QaTicketList v-bind="shared" :issues="done" />
        </section>
        <section class="space-y-1.5">
          <h2 class="text-sm font-semibold text-rose-700">↩ ตีกลับ · {{ back.length }} ใบ</h2>
          <QaTicketList v-bind="shared" :issues="back" />
        </section>
        <section class="space-y-1.5">
          <h2 class="text-sm font-semibold text-slate-700">🐞 บั๊กที่เปิด · {{ view!.bugs.length }} ใบ</h2>
          <QaTicketList v-bind="shared" :issues="view!.bugs" />
        </section>
        <section v-if="!proj" class="space-y-1.5">
          <h2 class="text-sm font-semibold text-slate-700">งานอื่นที่จดไว้ · {{ extras.length }} งาน</h2>
          <p v-if="!extras.length" class="text-xs text-slate-400 py-2">ไม่มีรายการ</p>
          <ul v-else class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
            <li v-for="t in extras" :key="t.id" class="flex items-center gap-3 px-3 py-2 text-sm">
              <span class="text-[11px] text-slate-400 w-24 shrink-0">{{ shortDay(t.day) }}</span>
              <span class="flex-1 select-text" :class="t.done ? 'text-slate-700' : 'text-slate-400'">{{ t.text }}</span>
              <span v-if="!t.done" class="text-[11px] rounded px-1.5 bg-amber-50 text-amber-700">ยังไม่เสร็จ</span>
            </li>
          </ul>
        </section>

        <details class="bg-white border border-slate-200 rounded-lg">
          <summary class="cursor-pointer px-3 py-2 text-sm text-slate-600">{{ byMonth ? 'แยกตามเดือน' : 'แยกตามวัน' }}</summary>
          <table class="w-full text-xs mx-3 mb-3">
            <tbody class="divide-y divide-slate-100">
              <tr v-for="d in perDay" :key="d.day">
                <td class="py-1.5 w-32 text-slate-500">{{ d.label }}</td>
                <td class="py-1.5 text-slate-600">ผ่าน {{ d.done }} · ตีกลับ {{ d.back }} · เปิดบั๊ก {{ d.bugs }} · งานอื่น {{ d.extras }}</td>
              </tr>
            </tbody>
          </table>
        </details>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import QaTicketList from '@renderer/components/shared/QaTicketList.vue'
import { useToastStore } from '@renderer/stores/toast'
import { PROJECT_COLOR } from '@renderer/components/shared/projectColor'
import { QA_PROJECTS, isClosed, localYMD, reportByEpic, reportByProject, reportFor, reportText } from '@shared/qaplan'
import type { QaIssue, QaReport } from '@shared/qaplan'

const toast = useToastStore()
const today = localYMD(new Date())
const baseUrl = ref('')
const report = ref<QaReport | null>(null)
const loading = ref(false)
const error = ref('')

const shift = (days: number, d = new Date()) => {
  const x = new Date(d)
  x.setDate(x.getDate() + days)
  return localYMD(x)
}
// สัปดาห์เริ่มวันจันทร์
const monday = (() => {
  const d = new Date()
  return shift(-((d.getDay() + 6) % 7), d)
})()
const firstOfMonth = today.slice(0, 8) + '01'
// ย้อนหลัง n เดือนถึงวันนี้ (นับวันนี้ด้วย)
const monthsAgo = (n: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() - n)
  return shift(1, d)
}
const ranges = [
  { label: 'วันนี้', from: today, to: today },
  { label: 'เมื่อวาน', from: shift(-1), to: shift(-1) },
  { label: 'สัปดาห์นี้', from: monday, to: today },
  { label: 'สัปดาห์ก่อน', from: shift(-7, new Date(`${monday}T12:00:00`)), to: shift(-1, new Date(`${monday}T12:00:00`)) },
  { label: 'เดือนนี้', from: firstOfMonth, to: today },
  { label: '3 เดือน', from: monthsAgo(3), to: today },
  { label: '6 เดือน', from: monthsAgo(6), to: today },
  { label: '1 ปี', from: monthsAgo(12), to: today },
]
const from = ref(firstOfMonth)
const to = ref(today)
const proj = ref('')
const tabs = [{ id: '', name: 'ทั้งหมด' }, ...Object.entries(QA_PROJECTS).map(([id, name]) => ({ id, name }))]
// รายงานหลังกรองโปรเจกต์ — การ์ด รายการ และตารางรายวันใช้ตัวนี้
const view = computed(() => (report.value ? reportFor(report.value, proj.value) : null))
const byProject = computed(() => (report.value ? reportByProject(report.value) : []))
const byEpic = computed(() => (view.value ? reportByEpic(view.value) : []))
const openIssue = (key: string) => window.qaApi.openExternal(`${baseUrl.value}/browse/${key}`)

const uniq = (list: QaIssue[]) => [...new Map(list.map((i) => [i.key, i])).values()]
const moved = computed(() => uniq(view.value?.parts.flatMap((d) => d.moved) ?? []))
const done = computed(() => moved.value.filter(isClosed))
const back = computed(() => moved.value.filter((i) => !isClosed(i)))
const extras = computed(() => view.value?.extras ?? [])
const cards = computed(() => [
  { label: 'ทดสอบทั้งหมด', n: moved.value.length, cls: 'text-slate-800' },
  { label: 'ผ่าน (Done)', n: done.value.length, cls: 'text-emerald-600' },
  { label: 'ตีกลับ', n: back.value.length, cls: 'text-rose-600' },
  { label: 'เปิดบั๊ก', n: view.value?.bugs.length ?? 0, cls: 'text-amber-600' },
  { label: 'งานอื่นเสร็จ', n: extras.value.filter((t) => t.done).length, cls: 'text-indigo-600' },
])
const byMonth = computed(() => (view.value?.parts ?? []).some((p) => p.from !== p.to))
const inPart = (day: string, p: { from: string; to: string }) => day >= p.from && day <= p.to
const perDay = computed(() =>
  (view.value?.parts ?? [])
    .map((p) => ({
      day: p.from,
      label: byMonth.value
        ? new Date(`${p.from}T12:00:00`).toLocaleDateString('th-TH', { month: 'short', year: 'numeric' })
        : shortDay(p.from),
      done: p.moved.filter(isClosed).length,
      back: p.moved.filter((i) => !isClosed(i)).length,
      bugs: view.value!.bugs.filter((b) => inPart(b.created.slice(0, 10), p)).length,
      extras: extras.value.filter((t) => inPart(t.day, p)).length,
    }))
    .filter((d) => d.done + d.back + d.bugs + d.extras > 0)
)
const shared = computed(() => ({ plan: {}, ticked: {}, fresh: new Set<string>(), baseUrl: baseUrl.value }))
const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })

function pick(f: string, t: string) {
  from.value = f
  to.value = t
  load()
}

let seq = 0
async function load() {
  if (!from.value || !to.value) return
  const mine = ++seq
  loading.value = true
  error.value = ''
  try {
    const r = await window.qaApi.getQaReport(from.value, to.value)
    if (mine === seq) report.value = r
  } catch (e) {
    if (mine === seq) error.value = (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
  } finally {
    if (mine === seq) loading.value = false
  }
}

async function copy() {
  if (!report.value) return
  await navigator.clipboard.writeText(reportText(view.value!, baseUrl.value))
  toast.show('คัดลอกสรุปแล้ว', 'success', 2000)
}

onMounted(async () => {
  baseUrl.value = (await window.qaApi.getQaPlan()).baseUrl
  load()
})
</script>
