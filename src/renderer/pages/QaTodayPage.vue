<template>
  <div class="flex flex-col h-full bg-slate-50">
    <div class="bg-white border-b border-slate-200">
      <div class="flex items-center justify-between px-6 pt-4 pb-2">
        <div>
          <h1 class="text-base font-semibold text-slate-800">QA วันนี้</h1>
          <p class="text-xs" :class="updatedToday ? 'text-slate-400' : 'text-rose-600 font-semibold'">{{ fetchedLabel }}<template v-if="!updatedToday"> · วันนี้ยังไม่ได้อัปเดต กดปุ่มด้านขวา</template></p>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <template v-if="buttonDay">
            <button
              v-if="buttonDay in featureDays"
              class="text-sm font-semibold px-3 py-2 rounded-md bg-amber-100 text-amber-800"
              :title="buttonLabel"
              @click="setFeatureDay(buttonDay, false)"
            >ยกเลิก{{ offLabel(buttonDay) }}</button>
            <template v-else>
              <button class="text-sm font-semibold px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" :title="buttonLabel" @click="setFeatureDay(buttonDay, true)">เทสฟีเจอร์ทั้งวัน</button>
              <button class="text-sm font-semibold px-3 py-2 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50" :title="buttonLabel" @click="setFeatureDay(buttonDay, true, 'leave')">ลางาน</button>
              <button class="text-sm font-semibold px-3 py-2 rounded-md border border-slate-200 bg-white text-rose-600 hover:bg-rose-50" :title="buttonLabel" @click="setFeatureDay(buttonDay, true, 'holiday')">วันหยุด</button>
            </template>
          </template>
          <button
            class="text-sm font-semibold px-4 py-2 rounded-md text-white disabled:opacity-50"
            :class="updatedToday ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-rose-600 hover:bg-rose-500'"
            :disabled="busy"
            @click="refresh"
          >{{ busy ? 'กำลังอัปเดต…' : 'อัปเดตแผนตอนนี้' }}</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 pb-3 text-xs">
        <div v-if="mode === 'plan'" class="flex flex-wrap items-center gap-1.5">
          <span class="text-slate-400">วัน</span>
          <button
            v-for="c in dayChips" :key="c.label"
            class="rounded-full border px-3 py-1 font-semibold disabled:text-slate-300"
            :class="selected === c.day ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-500'"
            @click="pickDay(c.day)"
          >{{ c.label }} · {{ shortDay(c.day) }}</button>
          <button class="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600" aria-label="วันก่อนหน้า" @click="pickDay(prevWorkday(selected))">◀</button>
          <input type="date" aria-label="เลือกวันที่" :value="selected" class="border border-slate-200 rounded-md px-2 py-1 bg-white" @change="pickDay(($event.target as HTMLInputElement).value)" />
          <button class="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-600" aria-label="วันถัดไป" @click="pickDay(followingWorkday(selected))">▶</button>
        </div>
        <label class="flex items-center gap-1.5 text-slate-400">
          โปรเจกต์
          <select v-model="proj" class="border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-700 font-semibold">
            <option value="">ทั้งหมด ({{ current.length }})</option>
            <option v-for="(name, id) in QA_PROJECTS" :key="id" :value="id">{{ name }} ({{ countOf(id) }})</option>
          </select>
        </label>
        <label class="flex items-center gap-1.5 text-slate-400">
          แสดง
          <select v-model="mode" class="border border-slate-200 rounded-md px-2 py-1 bg-white text-slate-700 font-semibold">
            <option v-for="m in modes" :key="m.id" :value="m.id">{{ m.label }}</option>
          </select>
        </label>
      </div>
    </div>

    <div class="flex-1 overflow-auto p-5 pb-24 space-y-4">
      <p v-if="view?.error" class="text-xs rounded-lg bg-rose-50 text-rose-700 px-3 py-2">
        ดึง Jira ไม่สำเร็จ: {{ view.error }}<template v-if="snap"> — ด้านล่างเป็นข้อมูลรอบก่อน</template>
      </p>
      <p v-if="!snap" class="text-sm text-slate-400">{{ busy ? 'กำลังดึงข้อมูลครั้งแรก…' : 'ยังไม่มีข้อมูล กด "อัปเดตแผนตอนนี้"' }}</p>

      <template v-else-if="mode === 'plan' && selected === startDay">
        <p v-if="isFeatureToday && isWorkdayToday" class="rounded-lg text-sm px-3 py-2" :class="isHoliday(today) ? 'bg-rose-100 text-rose-700 font-semibold' : 'bg-amber-100 text-amber-900'">วันนี้{{ offLabel(today) }} · คิวตั๋วเลื่อนไป {{ dayLabel(startDay) }}</p>
        <p v-else-if="startDay !== today" class="rounded-lg bg-rose-100 text-rose-700 font-semibold text-sm px-3 py-2">วันนี้เป็นวันหยุด · งานชุดแรกคือ {{ dayLabel(startDay) }}</p>

        <div class="flex flex-wrap items-center gap-2">
          <button class="text-sm font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 disabled:opacity-50" :disabled="syncing" @click="syncStatus">
            {{ syncing ? 'กำลังเช็ก Jira…' : '✓ อัปเดตสถานะงาน' }}
          </button>
          <span class="text-xs text-slate-400">Done / To Do ใน Jira จะถูกติ๊กว่าทำเสร็จ · คิวมีเฉพาะใบ Ready to test</span>
        </div>

        <!-- ชุดที่ต้องทำตอนนี้ -->
        <section class="rounded-xl border-2 border-indigo-400 bg-white p-4 space-y-3">
          <h2 class="text-base font-bold text-indigo-800">
            ต้องทำ{{ startDay === today ? 'วันนี้' : ` ${dayLabel(startDay)}` }} · {{ todayIssues.length }} ใบ
            <span class="text-xs font-normal text-slate-500">ทำแล้ว {{ doneCount }}</span>
          </h2>
          <template v-if="waitGroups.length">
            <h3 class="text-sm font-semibold text-amber-800 pt-2">รอทีม (ไม่อยู่ในรายการด้านล่าง) · {{ waitGroups.reduce((n, g) => n + g.items.length, 0) }} ใบ</h3>
            <div v-for="g in waitGroups" :key="g.id" class="space-y-1.5">
              <p class="inline-block rounded px-2 py-0.5 text-sm font-bold" :class="PROJECT_COLOR[g.id]">{{ g.name }} · {{ g.items.length }} ใบ</p>
              <QaWaitList :items="g.items" :base-url="shared.baseUrl" />
            </div>
          </template>
          <p class="text-xs text-slate-400">แบ่งเป็นรอบทดสอบ · เตรียมครั้งเดียวแล้วเทียบทุกใบในรอบ · กดคัดลอก prompt ไปวางใน Claude Code</p>
          <QaRoundList :rounds="roundsOf(todayIssues)" :shared="shared" :results="view?.roundsFile?.results" tickable @tick="tick" />
          <h3 class="text-sm font-semibold text-slate-700 pt-2">งานนอกคิว (assign ให้คุณ) · {{ inProj(side).length + inProj(sideDone).length }} ใบ</h3>
          <p class="text-xs text-slate-400">เปิดหรืออัปเดตใน 14 วัน · task ใหม่เข้ามาเมื่อกดอัปเดต · ใบเก่ากว่านี้ดูที่ "แสดง: ตั๋วของฉัน"</p>
          <p v-if="!sideGroups.length" class="text-xs text-slate-400">ไม่มีรายการ</p>
          <div v-for="g in sideGroups" :key="g.id" class="space-y-1.5">
            <p class="inline-block rounded px-2 py-0.5 text-sm font-bold" :class="PROJECT_COLOR[g.id]">{{ g.name }} · {{ g.issues.length }} ใบ</p>
            <QaTicketList v-if="g.open.length" v-bind="shared" :issues="g.open" :ticked="sideChecks.checked" tickable @tick="tick" />
            <QaTicketList v-if="g.done.length" v-bind="shared" :issues="g.done" :ticked="doneMap" tickable locked />
          </div>
          <template v-if="noTicketTables.length">
            <h3 class="text-sm font-semibold text-rose-700 pt-2">ตาราง test case ที่ยังไม่มีตั๋ว · {{ noTicketTables.length }}</h3>
            <p class="text-xs text-slate-400">อัปเดตใน 14 วัน และไม่พบตั๋ว [QA] ที่แนบลิงก์ตารางนี้</p>
            <QaReportList :reports="noTicketTables" no-ticket @copy="copyTableTitle" @dismiss="dismiss" />
          </template>
          <h3 class="text-sm font-semibold text-slate-700 pt-2">ฟีเจอร์ที่ต้องออกแบบ test case · {{ designsOn(startDay).length }}</h3>
          <p class="text-xs text-slate-400">เพิ่มเข้าแผนสัปดาห์ละ {{ DESIGN_PER_WEEK }} ฟีเจอร์ · สัปดาห์นี้ {{ weekDesigns.length }} ฟีเจอร์ เสร็จแล้ว {{ weekDesigns.filter((d) => d.done).length }}</p>
          <QaDesignList :checks="view?.checks ?? {}" @tick="tick" :items="designsOn(startDay)" :base-url="shared.baseUrl" @dismiss="dismiss" />
          <QaExtraList :tasks="extraTasks" :day="startDay" placeholder="งานอื่นของวันนี้ เช่น เตรียมคอมสำหรับเทส" @action="extraAction" />
          <template v-if="!isFeatureToday">
            <h3 class="text-sm font-semibold text-slate-700 pt-2">รันเคสจากรายงาน</h3>
            <p v-if="!pinned.length" class="text-xs text-slate-400">ไม่มีชุดค้างของเดือนนี้และเดือนก่อน</p>
            <QaReportList v-else :reports="pinned" :checks="view?.checks ?? {}" :base-url="shared.baseUrl" @tick="tick" />
            <h3 class="text-sm font-semibold text-slate-700 pt-2">ออกแบบ test case</h3>
            <QaTicketList v-bind="shared" :issues="designs" :ticked="sideChecks.checked" tickable @tick="tick" />
            <button v-if="missing.length" class="text-xs text-amber-700 hover:underline" @click="mode = 'cases'">
              ฟีเจอร์พร้อมทดสอบที่ยังไม่มี test case {{ missing.length }} ใบ
            </button>
          </template>
        </section>

        <details class="bg-white border border-slate-200 rounded-lg">
          <summary class="cursor-pointer px-3 py-2 text-sm text-slate-600">ตารางเวลา · ตัวเลขรวม · เอกสารรอบทดสอบ</summary>
          <div class="px-3 pb-3 space-y-3 text-xs">
            <table class="w-full">
              <tbody class="divide-y divide-slate-100">
                <tr v-for="[time, what] in schedule" :key="time">
                  <td class="py-1.5 font-mono text-slate-500 w-32">{{ time }}</td>
                  <td class="py-1.5 text-slate-600">{{ what }}</td>
                </tr>
              </tbody>
            </table>
            <p class="text-slate-500">เข้า Ready to test ใน 3 วัน {{ fresh.size }} · Ready to test ทั้งหมด {{ snap.ready.length }} · นิ่งเกิน 30 วัน {{ staleCount }} (คุยกับ PM)</p>
            <div class="flex flex-wrap items-center gap-3">
              <button v-for="(url, k) in roundDocs" :key="k" class="text-indigo-600 hover:underline" @click="openDoc(url)">เอกสารรอบทดสอบ {{ QA_PROJECTS[k] }} ↗</button>
            </div>
          </div>
        </details>
      </template>

      <template v-else-if="mode === 'plan' && selected < today">
        <h2 class="text-base font-bold text-slate-700">{{ dayLabel(selected) }}</h2>
        <QaExtraList :tasks="extraTasks" :day="selected" placeholder="จดงานที่ทำไปแล้ววันนั้น เช่น เตรียมคอมสำหรับเทส" @action="extraAction" />
        <p v-if="pastError" class="text-xs rounded-lg bg-rose-50 text-rose-700 px-3 py-2">{{ pastError }}</p>
        <p v-if="pastLoading" class="text-xs text-slate-400">กำลังดึง…</p>
        <h3 class="text-sm font-semibold text-slate-700">ใบที่คุณย้ายออกจาก Ready to test · {{ inProj(yMoved).length }} ใบ</h3>
        <h4 class="text-xs font-semibold text-emerald-700">✓ Done · {{ inProj(yMovedDone).length }} ใบ</h4>
        <QaTicketList v-bind="shared" :issues="inProj(yMovedDone)" />
        <h4 class="text-xs font-semibold text-rose-700 pt-1">↩ ตีกลับ To Do · {{ inProj(yMovedBack).length }} ใบ</h4>
        <QaTicketList v-bind="shared" :issues="inProj(yMovedBack)" />
        <h3 class="text-sm font-semibold text-slate-700 pt-2">อยู่ในคิววันนั้นแต่ยังไม่เสร็จ · {{ inProj(yLeft).length }} ใบ</h3>
        <p v-if="!yLog" class="text-xs text-slate-400">ไม่มีบันทึกคิวของวันนั้น (แอปจดคิวรายวันตั้งแต่ 26 ธ.ค. เก็บย้อนหลัง 30 วันที่มีคิว)</p>
        <QaTicketList v-else v-bind="shared" :issues="inProj(yLeft)" show-day />
      </template>

      <template v-else-if="mode === 'plan'">
        <div class="flex flex-wrap items-center gap-3">
          <h2 class="text-base font-bold text-slate-700">{{ dayLabel(selected) }} · {{ dayIssues.length }} ใบ</h2>
        </div>
        <QaExtraList :tasks="extraTasks" :day="selected" placeholder="จดงานล่วงหน้าของวันนี้" @action="extraAction" />
        <p v-if="!dayIssues.length" class="text-xs text-slate-400">{{ selected in featureDays ? `${offLabel(selected)} · ไม่มีคิวตั๋ว` : 'ยังไม่มีคิวของวันนี้ (แผนล่วงหน้า 5 วันทำงาน)' }}</p>
        <QaRoundList v-if="dayIssues.length" tickable @tick="tick" :rounds="roundsOf(dayIssues)" :shared="shared" :results="view?.roundsFile?.results" />
        <template v-if="designsOn(selected).length">
          <h3 class="text-sm font-semibold text-slate-700 pt-2">ฟีเจอร์ที่ต้องออกแบบ test case · {{ designsOn(selected).length }}</h3>
          <QaDesignList :checks="view?.checks ?? {}" @tick="tick" :items="designsOn(selected)" :base-url="shared.baseUrl" @dismiss="dismiss" />
        </template>
      </template>

      <template v-else-if="mode === 'cases'">
        <p v-if="view?.reportsError" class="text-xs rounded-lg bg-rose-50 text-rose-700 px-3 py-2">{{ view.reportsError }}</p>
        <h2 class="text-sm font-semibold text-slate-700">ตั๋วออกแบบ test case ของคุณ</h2>
        <QaTicketList v-bind="shared" :issues="inProj(designs)" />

        <h2 class="text-sm font-semibold text-slate-700">ฟีเจอร์พร้อมทดสอบที่ยังไม่มี test case ({{ inProj(missing).length }})</h2>
        <p class="text-xs text-slate-400">Story / Task ที่ Ready to test (อัปเดตใน 30 วัน) และไม่พบเคสในรายงานหรือ case doc · สร้าง Subtask ใต้ใบนั้น assign ให้ตัวเอง label qa-test-design</p>
        <ul v-if="inProj(missing).length" class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
          <li v-for="i in inProj(missing)" :key="i.key" class="flex items-center gap-2 px-3 py-2">
            <button class="font-mono text-xs text-indigo-600 hover:underline shrink-0" @click="openIssue(i.key)">{{ i.key }}</button>
            <span class="text-[11px] rounded px-1.5 shrink-0" :class="i.status.toLowerCase() === 'ready to test' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'">{{ i.status }}</span>
            <span class="flex-1 min-w-0 text-sm text-slate-700 select-text">{{ i.summary }}</span>
            <button class="text-xs rounded-md bg-indigo-600 text-white px-2.5 py-1 shrink-0" @click="copyTitle(i)">คัดลอกชื่อตั๋ว</button>
            <button class="text-xs text-slate-400 hover:text-slate-600 shrink-0" @click="dismiss(i.key)">ไม่ต้องมี</button>
          </li>
        </ul>

        <h2 class="text-sm font-semibold text-slate-700">ตาราง test case ที่ยังไม่มีตั๋ว ({{ noTicketTables.length }})</h2>
        <QaReportList v-if="noTicketTables.length" :reports="noTicketTables" no-ticket @copy="copyTableTitle" @dismiss="dismiss" />

        <h2 class="text-sm font-semibold text-slate-700">รายงานที่ยังมีงานค้าง</h2>
        <p class="text-xs text-slate-400">ตัวเลขจากเว็บ qa-test-reports · บันทึกผลในหน้ารายงานเหมือนเดิม</p>
        <QaReportList :reports="proj ? openReports.filter((r) => r.project === QA_PROJECTS[proj]) : openReports" />
      </template>

      <template v-else-if="mode === 'all' && !proj">
        <p class="text-sm text-slate-500">เลือกโปรเจกต์เพื่อดูตั๋วแบ่งเป็นรอบ</p>
        <div class="flex flex-wrap gap-2">
          <button v-for="(name, id) in QA_PROJECTS" :key="id" class="rounded-lg px-3 py-2 text-sm font-semibold" :class="PROJECT_COLOR[id]" @click="proj = id">{{ name }} · {{ countOf(id) }}</button>
        </div>
      </template>

      <template v-else-if="mode === 'all'">
        <div class="flex flex-wrap items-center gap-3">
          <button
            v-if="roundDocs[projectKey]"
            class="text-xs font-semibold rounded-md border border-indigo-200 bg-indigo-50 text-indigo-700 px-3 py-1.5"
            @click="openDoc(roundDocs[projectKey])"
          >เปิดเอกสารรอบทดสอบ ↗</button>
          <input v-model="search" type="search" placeholder="ค้นเลขตั๋ว / คำ" class="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white" />
          <label class="text-xs text-slate-500 flex items-center gap-1.5"><input v-model="showOld" type="checkbox" /> รวมใบที่นิ่งเกิน 30 วัน</label>
        </div>
        <p class="text-xs text-slate-400">รอบบนสุดด่วนสุด · รอบที่ไม่มีขั้นตอนเขียนไว้ จัดตาม Epic / ใบแม่ สูงสุด 8 ใบ</p>
        <QaRoundList tickable @tick="tick" :rounds="rounds" :shared="shared" :results="view?.roundsFile?.results" show-day />
      </template>

      <template v-else>
        <p class="text-xs text-slate-400">{{ listNote }}</p>
        <QaTicketList v-bind="shared" :issues="inProj(listIssues)" show-day />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref } from 'vue'
import QaTicketList from '@renderer/components/shared/QaTicketList.vue'
import QaReportList from '@renderer/components/shared/QaReportList.vue'
import QaExtraList from '@renderer/components/shared/QaExtraList.vue'
import QaRoundList from '@renderer/components/shared/QaRoundList.vue'
import QaDesignList from '@renderer/components/shared/QaDesignList.vue'
import QaWaitList from '@renderer/components/shared/QaWaitList.vue'
import { FOLLOW } from '@renderer/components/shared/follow'
import { buildRounds } from '@shared/qarounds'
import { isOthersReport, designQueue, designTitle, isDesignTicket, isReady, sideTasks, tableTicketTitle, tablesWithoutTicket } from '@shared/qacases'
import { PROJECT_COLOR } from '@renderer/components/shared/projectColor'
import { useToastStore } from '@renderer/stores/toast'
import { DESIGN_PER_WEEK, applyChecks, QA_PROJECTS, weekOf, ageDays, extrasFor, isClosed, localYMD, nextDay, openDays, prevWorkday, projectOf, score, workdays } from '@shared/qaplan'
import type { CaseReport } from '@shared/qacases'
import type { ExtraAction, QaIssue, QaPast, QaView, OffKind } from '@shared/qaplan'

// เอกสารรอบทดสอบที่ทำไว้เป็น artifact (เปิดในเบราว์เซอร์)
const roundDocs: Record<string, string> = {
  TKRD: 'https://claude.ai/artifact/9N8YFC4MiDVeg6JstEgphy',
  SRS: 'https://claude.ai/artifact/4JK6j5SCt1jkLaXhv8HnFy',
}
const openDoc = (url: string) => window.qaApi.openExternal(url)

const view = ref<QaView | null>(null)
const mode = ref('plan')
const modes = [
  { id: 'plan', label: 'แผนงานตามวัน' },
  { id: 'all', label: 'ตั๋ว Ready to test ทั้งหมด' },
  { id: 'cases', label: 'เคสทดสอบ' },
  { id: 'mine', label: 'ตั๋วของฉัน' },
  { id: 'new', label: 'ตั๋วใหม่' },
  { id: 'waiting', label: 'รอ / ติด' },
]
const search = ref('')
const showOld = ref(false)
const busy = ref(false)
const today = ref(localYMD(new Date()))
const toast = useToastStore()

const snap = computed(() => view.value?.snapshot ?? null)
const plan = computed(() => view.value?.state.plan ?? {})
const ticked = computed(() => view.value?.state.ticked ?? {})
const fresh = computed(() => new Set(snap.value?.fresh ?? []))
const shared = computed(() => ({
  plan: plan.value,
  ticked: ticked.value,
  fresh: fresh.value,
  baseUrl: view.value?.baseUrl ?? '',
}))

const fetchedLabel = computed(() =>
  snap.value
    ? `ข้อมูล Jira ณ ${new Date(snap.value.fetchedAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}`
    : 'ยังไม่เคยดึงข้อมูล'
)
const updatedToday = computed(() => !!snap.value && localYMD(new Date(snap.value.fetchedAt)) === today.value)
const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'short' })

const byKey = computed(() => new Map([...(snap.value?.ready ?? []), ...(snap.value?.closed ?? [])].map((i) => [i.key, i])))
const ranked = (list: QaIssue[]) =>
  [...list].sort((a, b) => score(b, fresh.value, today.value) - score(a, fresh.value, today.value) || a.created.localeCompare(b.created))

const issuesOn = (day: string) =>
  Object.keys(plan.value)
    .filter((k) => plan.value[k].day === day && byKey.value.has(k))
    .map((k) => byKey.value.get(k)!)
    .sort((a, b) => plan.value[b.key].moved - plan.value[a.key].moved || score(b, fresh.value, today.value) - score(a, fresh.value, today.value) || a.key.localeCompare(b.key))

const featureDays = computed(() => view.value?.state.featureDays ?? {})
const isFeatureToday = computed(() => today.value in featureDays.value)
const upcomingFeatureDays = computed(() => Object.keys(featureDays.value).filter((d) => d > today.value).sort())
// วันหยุด: ปุ่มลางาน / เทสฟีเจอร์ หมายถึงวันทำงานถัดไป ไม่ใช่วันหยุดนั้น
const isWorkdayToday = computed(() => workdays(today.value, 1)[0] === today.value)
const actionDay = computed(() => (isWorkdayToday.value ? today.value : startDay.value))
const startDay = computed(() => openDays(today.value, 1, featureDays.value)[0])
// ปุ่มบนหัวหน้า: ทำกับวันที่กำลังดู (ย้อนหลังและหน้าอื่นไม่แสดง)
const buttonDay = computed(() => {
  if (!snap.value || mode.value !== 'plan' || selected.value < today.value) return ''
  return selected.value === startDay.value ? actionDay.value : selected.value
})
const buttonLabel = computed(() => (buttonDay.value === today.value ? 'วันนี้' : shortDay(buttonDay.value)))
async function setFeatureDay(day: string, on: boolean, kind: OffKind = 'feature') {
  view.value = await window.qaApi.setQaFeatureDay(day, on, kind)
}
const isLeave = (day: string) => !!view.value?.state.leaveDays?.includes(day)
const isHoliday = (day: string) => !!view.value?.state.holidayDays?.includes(day)
const offLabel = (day: string) => (isHoliday(day) ? 'วันหยุด' : isLeave(day) ? 'ลางาน' : 'เทสฟีเจอร์ทั้งวัน')
function pickFeatureDay(e: Event) {
  const input = e.target as HTMLInputElement
  if (input.value) setFeatureDay(input.value, true)
  input.value = ''
}
const todayIssues = computed(() => issuesOn(startDay.value).filter(mineOnly))
const doneCount = computed(() => todayIssues.value.filter((i) => ticked.value[i.key]).length)
const groupByProject = (issues: QaIssue[]) =>
  Object.entries(QA_PROJECTS)
    .map(([id, name]) => ({ id, name, issues: issues.filter((i) => projectOf(i.key) === id) }))
    .filter((g) => g.issues.length)
    // โปรเจกต์ที่มีใบบนสุดของคิวขึ้นก่อน
    .sort((a, b) => issues.indexOf(a.issues[0]) - issues.indexOf(b.issues[0]))
const staleCount = computed(() => (snap.value?.ready ?? []).filter((i) => ageDays(i, today.value) > 30).length)

const schedule = computed(() => {
  if (isLeave(today.value) || isHoliday(today.value)) return []
  if (isFeatureToday.value) {
    return [
      ['09:00–09:30', 'คัดกรองของใหม่ · ใบด่วนมากให้แจ้งทีมว่าจะทดสอบวันถัดไป'],
      ['09:30–16:30', 'เทสฟีเจอร์ทั้งวัน'],
      ['16:30–17:00', 'คอมเมนต์ผลใน Jira · สรุปวัน'],
    ]
  }
  return [
    ['09:00–09:30', 'คัดกรองของใหม่ · เช็คว่า deploy ขึ้น UAT แล้วและมี AC ชัด ไม่ครบให้ถามกลับ'],
    ['09:30–12:00', 'ทดสอบคิวจากบนลงล่าง (ใบที่เลื่อนมาก่อน)'],
    ['13:00–14:30', `ทดสอบคิวต่อ · ${groupByProject(todayIssues.value).map((g) => g.name).join(', ')}`],
    ['14:30–15:30', 'รันเคสจากรายงาน'],
    ['15:30–16:30', 'ออกแบบ test case'],
    ['16:30–17:00', 'คอมเมนต์ผลใน Jira · ปิดหรือตีกลับตั๋ว · สรุปวัน'],
  ]
})

// ใบที่ตามแล้วรอทีมอยู่ที่เดิมพร้อมป้าย
provide(FOLLOW, computed(() => ({ waiting: view.value?.waiting ?? {}, today: today.value })))
// งานที่ตั๋ว QA เป็นของคนอื่นไม่แสดง
const others = computed(() => new Set(view.value?.others))
const me = computed(() => snap.value?.mine[0]?.assignee)
const mineOnly = (i: { key: string }) => !others.value.has(i.key)
// ใบที่รอทีมแต่ไม่โผล่ในรายการของวันนี้ (เช่น เปลี่ยนเป็น BLOCKED) ยังต้องเห็นเพื่อตามต่อ
const shownKeys = computed(
  () => new Set([...todayIssues.value, ...side.value, ...sideDone.value, ...designs.value].map((i) => i.key).concat(designsOn(startDay.value).map((d) => d.key)))
)
const waitGroups = computed(() =>
  Object.entries(QA_PROJECTS)
    .map(([id, name]) => ({
      id,
      name,
      items: Object.values(view.value?.waiting ?? {})
        .filter((w) => projectOf(w.issue.key) === id && (!proj.value || proj.value === id) && !shownKeys.value.has(w.issue.key))
        .sort((a, b) => a.since.localeCompare(b.since)),
    }))
    .filter((g) => g.items.length)
)
// ติ๊กเองของงานนอกคิวและตั๋วออกแบบเคส
const sideChecks = computed(() => applyChecks(snap.value?.mine ?? [], view.value?.checks ?? {}, today.value))
const side = computed(() => sideTasks(sideChecks.value.issues.filter(mineOnly), new Set(todayIssues.value.map((i) => i.key)), today.value))
const sideDone = computed(() =>
  updatedToday.value ? (snap.value?.mineDone ?? []).filter((i) => mineOnly(i) && !isDesignTicket(i) && !todayIssues.value.some((t) => t.key === i.key)) : []
)
// งานนอกคิวแยกตามโปรเจกต์: ใบที่ยังค้างก่อน แล้วใบที่ปิดแล้ววันนี้
const sideGroups = computed(() =>
  groupByProject(inProj([...side.value, ...sideDone.value])).map((g) => ({
    ...g,
    open: g.issues.filter((i) => !sideDone.value.includes(i)),
    done: g.issues.filter((i) => sideDone.value.includes(i)),
  }))
)
const doneMap = computed(() => Object.fromEntries(sideDone.value.map((i) => [i.key, today.value])))
const noTicketTables = computed(() => {
  const list = tablesWithoutTicket(view.value?.reports ?? [], view.value?.dismissed ?? [], today.value)
  return proj.value ? list.filter((r) => r.project === QA_PROJECTS[proj.value]) : list
})
async function copyTableTitle(r: CaseReport) {
  await navigator.clipboard.writeText(tableTicketTitle(r))
  toast.show('คัดลอกชื่อตั๋วแล้ว', 'success', 2000)
}
const designs = computed(() => applyChecks(designQueue(snap.value?.mine ?? []), view.value?.checks ?? {}, today.value).issues.filter(mineOnly))
const missing = computed(() => (snap.value?.missing ?? []).filter((i) => isReady(i) && !others.value.has(i.key)))
const openReports = computed(() => (view.value?.reports ?? []).filter((r) => (r.untested || r.fail || r.blocked) && !isOthersReport(r, me.value)))
const reportDone = (r: CaseReport) => {
  const at = view.value?.checks?.[`report:${r.url}`]
  if (!at) return false
  const day = localYMD(new Date(at))
  return day < today.value && r.updated <= day
}
const pinned = computed(() =>
  (view.value?.runPins ?? []).flatMap((u) => (view.value?.reports ?? []).filter((r) => r.url === u && !reportDone(r) && !isOthersReport(r, me.value)))
)
const openIssue = (key: string) => window.qaApi.openExternal(`${view.value?.baseUrl}/browse/${key}`)
async function copyTitle(i: QaIssue) {
  await navigator.clipboard.writeText(designTitle(i))
  toast.show('คัดลอกชื่อตั๋วแล้ว', 'success', 2000)
}
async function dismiss(key: string) {
  view.value = await window.qaApi.dismissQaDesign(key)
}

const matches = (i: QaIssue) => !search.value || `${i.key} ${i.summary}`.toLowerCase().includes(search.value.toLowerCase())
const projectKey = computed(() => (mode.value === 'all' ? proj.value : ''))
const designItems = computed(() => Object.values(view.value?.designs ?? {}))
const designsOn = (day: string) => inProj(designItems.value.filter((d) => d.day === day).map((d) => ({ ...d, key: d.issue.key })))
const weekDesigns = computed(() => designItems.value.filter((d) => weekOf(d.first) === weekOf(startDay.value)))
const openKeys = computed(() => new Set((snap.value?.ready ?? []).filter(mineOnly).map((i) => i.key)))
const toRounds = (issues: QaIssue[]) => buildRounds(issues, view.value?.roundsFile ?? null, openKeys.value)
// รอบของรายการตามวัน: เรียงตามโปรเจกต์เหมือนเดิม แล้วตามลำดับคิว
const roundsOf = (issues: QaIssue[]) => toRounds(groupByProject(inProj(issues)).flatMap((g) => g.issues))
const rounds = computed(() =>
  toRounds(
    ranked(
      (snap.value?.ready ?? []).filter(
        (i) => projectOf(i.key) === projectKey.value && i.type !== 'Epic' && mineOnly(i) && matches(i) &&
          (showOld.value || search.value !== '' || ageDays(i, today.value) <= 30)
      )
    )
  )
)

const listIssues = computed(() =>
  mode.value === 'mine' ? snap.value?.mine ?? [] : mode.value === 'new' ? snap.value?.created ?? [] : snap.value?.waiting ?? []
)
const listNote = computed(() =>
  mode.value === 'mine' ? 'ตั๋วที่ assign ให้คุณและยังไม่ Done'
    : mode.value === 'new' ? 'ตั๋วที่เปิดใน 3 วันล่าสุดจาก BA / PM / Dev'
    : 'BLOCKED และ Need Advise ต้องตามคน · In Review คืองานที่กำลังจะเข้า QA'
)

const proj = ref('')
// ตัวกรองวัน: '' = วันทำงานปัจจุบัน (ขยับตามวันเอง)
const day = ref('')
const selected = computed(() => day.value || startDay.value)
// ย้อนหลัง: เมื่อวานมากับรอบดึงเช้า วันอื่นดึงเมื่อเลือก
const picked = ref<QaPast | null>(null)
const pastError = ref('')
const pastLoading = ref(false)
const lastDay = computed(() => snap.value?.yesterday?.day ?? prevWorkday(today.value))
const yMoved = computed(() => {
  if (selected.value === snap.value?.yesterday?.day) return snap.value.yesterday.moved
  return picked.value?.day === selected.value ? picked.value.moved : []
})
// แยกตามสถานะตอนนี้: ปิดแล้ว = Done · ที่เหลือ = ตีกลับ (To Do หรือ dev รับไปแก้ต่อแล้ว)
const yMovedDone = computed(() => yMoved.value.filter(isClosed))
const yMovedBack = computed(() => yMoved.value.filter((i) => !isClosed(i)))
const yLog = computed(() => view.value?.history?.[selected.value])
const followingWorkday = (ymd: string) => workdays(nextDay(ymd), 1)[0]
async function pickDay(value: string) {
  if (!value) return
  pastError.value = ''
  pastLoading.value = false
  // วันหยุดที่ตรงกับ "วันนี้" ให้แสดงชุดงานปัจจุบัน
  day.value = value === startDay.value || value === today.value ? '' : value
  if (!day.value || value >= today.value || value === snap.value?.yesterday?.day) return
  pastLoading.value = true
  try {
    const result = await window.qaApi.getQaPast(value)
    if (selected.value === value) picked.value = result // กดเลื่อนเร็ว ๆ เอาเฉพาะผลของวันล่าสุด
  } catch (e) {
    if (selected.value === value) pastError.value = (e as Error).message
  } finally {
    if (selected.value === value) pastLoading.value = false
  }
}
// ค้าง = อยู่ในคิววันนั้น ไม่ได้ติ๊ก และยังเป็น Ready to test
const yLeft = computed(() =>
  (yLog.value?.planned ?? [])
    .filter((k) => !yLog.value!.done.includes(k) && byKey.value.has(k))
    .map((k) => byKey.value.get(k)!)
)
const extraTasks = computed(() =>
  extrasFor(view.value?.extras ?? [], selected.value, selected.value === startDay.value, today.value)
)
async function extraAction(action: ExtraAction) {
  view.value = await window.qaApi.qaExtraTask(action)
}
const dayIssues = computed(() => issuesOn(selected.value))
const inProj = <T extends { key: string }>(issues: T[]) =>
  proj.value ? issues.filter((i) => projectOf(i.key) === proj.value) : issues
const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })

const dayChips = computed(() => [
  { label: 'เมื่อวาน', day: lastDay.value },
  { label: 'วันนี้', day: startDay.value },
  { label: 'ถัดไป', day: openDays(nextDay(startDay.value), 1, featureDays.value)[0] },
])

// รายการที่กำลังดูก่อนกรองโปรเจกต์ ใช้นับเลขในตัวกรอง
const current = computed<{ key: string }[]>(() => {
  if (mode.value === 'all') return snap.value?.ready ?? []
  if (mode.value === 'cases') return [...designs.value, ...missing.value]
  if (mode.value !== 'plan') return listIssues.value
  return selected.value < today.value ? [...yMoved.value, ...yLeft.value] : dayIssues.value
})
const countOf = (id: string) => current.value.filter((i) => projectOf(i.key) === id).length

async function load() {
  today.value = localYMD(new Date())
  view.value = await window.qaApi.getQaPlan()
  busy.value = view.value.refreshing
}
async function refresh() {
  busy.value = true
  try {
    view.value = await window.qaApi.refreshQaPlan()
  } finally {
    busy.value = false
  }
}
const syncing = ref(false)
async function syncStatus() {
  syncing.value = true
  try {
    view.value = await window.qaApi.syncQaStatus()
    if (!view.value.error) toast.show(`อัปเดตแล้ว ทำเสร็จ ${doneCount.value}/${todayIssues.value.length} ใบ`, 'success', 2500)
  } finally {
    syncing.value = false
  }
}
async function tick(key: string, done: boolean) {
  view.value = await window.qaApi.tickQaPlan(key, done)
}
let stop: (() => void) | null = null
let clock: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  stop = window.qaApi.onQaPlanUpdated(load)
  load()
  clock = setInterval(() => (today.value = localYMD(new Date())), 60_000)
})
onUnmounted(() => {
  stop?.()
  clearInterval(clock)
})
</script>
