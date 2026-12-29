<template>
  <p v-if="!issues.length" class="text-xs text-slate-400 py-2">ไม่มีรายการ</p>
  <ul v-else class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
    <li v-for="i in issues" :key="i.key" class="flex items-start gap-3 px-3 py-2.5 has-[[data-followed]]:bg-emerald-50/60">
      <input
        v-if="tickable"
        type="checkbox"
        class="mt-1 w-4 h-4 accent-emerald-600"
        :disabled="locked"
        :checked="!!ticked[i.key]"
        :aria-label="`ทำแล้ว ${i.key}`"
        @change="emit('tick', i.key, ($event.target as HTMLInputElement).checked)"
      />
      <div class="flex-1 min-w-0">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="text-[11px] font-semibold rounded px-1.5" :class="PROJECT_COLOR[projectOf(i.key)]">{{ QA_PROJECTS[projectOf(i.key)] }}</span>
          <button class="font-mono text-xs text-indigo-600 hover:underline" @click="open(i.key)">{{ i.key }}</button>
          <span class="text-[11px] font-semibold" :class="i.priority === 'Highest' || i.priority === 'High' ? 'text-rose-600' : 'text-amber-700'">{{ i.priority }}</span>
          <span class="text-[11px] border rounded px-1.5" :class="i.type === 'Bug' ? 'text-rose-600 border-rose-200' : 'text-slate-500 border-slate-200'">{{ i.type }}</span>
          <span v-if="fresh.has(i.key)" class="text-[11px] rounded px-1.5 bg-orange-50 text-orange-700">ใหม่</span>
          <span v-if="plan[i.key]?.moved" class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800">เลื่อนมา {{ plan[i.key].moved }} ครั้ง</span>
          <span v-if="showDay && plan[i.key]" class="text-[11px] rounded px-1.5 bg-indigo-50 text-indigo-700">แผน {{ shortDay(plan[i.key].day) }}</span>
        </div>
        <p class="text-sm select-text" :class="ticked[i.key] && tickable ? 'line-through text-slate-300' : 'text-slate-700'">{{ i.summary }}</p>
        <p class="text-[11px] text-slate-400">
          {{ i.assignee }} · {{ i.status }}<template v-if="i.dueDate"> · ครบกำหนด {{ i.dueDate }}</template>
        </p>
        <QaFollow v-if="tickable && !locked && !ticked[i.key]" :issue-key="i.key" class="mr-3" />
        <button class="text-[11px] text-indigo-500 hover:underline" @click="toggle(i.key)">
          {{ i.key in details ? 'ซ่อน' : 'AC และคอมเมนต์ล่าสุด' }}
        </button>
        <pre v-if="i.key in details" class="mt-1 whitespace-pre-wrap break-words select-text font-sans text-xs text-slate-600 bg-slate-50 border-l-2 border-indigo-300 p-2">{{ details[i.key] }}</pre>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { QA_PROJECTS, projectOf } from '@shared/qaplan'
import type { PlanItem, QaIssue } from '@shared/qaplan'
import { PROJECT_COLOR } from './projectColor'
import QaFollow from './QaFollow.vue'

const props = defineProps<{
  issues: QaIssue[]
  plan: Record<string, PlanItem>
  ticked: Record<string, string>
  fresh: Set<string>
  baseUrl: string
  tickable?: boolean
  showDay?: boolean
  locked?: boolean // ติ๊กตาม Jira แก้ในแอปไม่ได้
}>()
const emit = defineEmits<{ tick: [key: string, done: boolean] }>()
const details = reactive<Record<string, string>>({})

const open = (key: string) => window.qaApi.openExternal(`${props.baseUrl}/browse/${key}`)
const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })

async function toggle(key: string) {
  if (key in details) {
    delete details[key]
    return
  }
  details[key] = 'กำลังดึง…'
  try {
    const d = await window.qaApi.getQaDetail(key)
    details[key] = (d.description || 'ตั๋วนี้ไม่มีรายละเอียด') + (d.lastComment ? `\n\n— คอมเมนต์ล่าสุด · ${d.lastComment}` : '')
  } catch (e) {
    details[key] = (e as Error).message
  }
}
</script>
