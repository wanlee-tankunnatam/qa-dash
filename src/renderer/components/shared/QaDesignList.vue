<template>
  <p v-if="!items.length" class="text-xs text-slate-400">วันนี้ไม่มีฟีเจอร์ในแผน</p>
  <ul v-else class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
    <li v-for="d in items" :key="d.issue.key" class="flex flex-wrap items-center gap-2 px-3 py-2 has-[[data-followed]]:bg-emerald-50/60">
      <input
        type="checkbox"
        class="w-4 h-4 accent-emerald-600"
        :checked="!!d.done"
        :disabled="!!d.done && !checks[`design:${d.issue.key}`]"
        :aria-label="`ออกแบบเคสเสร็จแล้ว ${d.issue.key}`"
        @change="emit('tick', `design:${d.issue.key}`, ($event.target as HTMLInputElement).checked)"
      />
      <span class="text-[11px] font-semibold rounded px-1.5" :class="PROJECT_COLOR[projectOf(d.issue.key)]">{{ QA_PROJECTS[projectOf(d.issue.key)] }}</span>
      <button class="font-mono text-xs text-indigo-600 hover:underline" @click="open(d.issue.key)">{{ d.issue.key }}</button>
      <span v-if="d.done" class="text-[11px] rounded px-1.5 bg-emerald-50 text-emerald-700">✓ เสร็จแล้ว</span>
      <span v-else-if="d.moved" class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800">เลื่อนมา {{ d.moved }} ครั้ง</span>
      <span class="flex-1 min-w-[12rem] text-sm select-text" :class="d.done ? 'line-through text-slate-300' : 'text-slate-700'">{{ d.issue.summary }}</span>
      <template v-if="!d.done">
        <button class="text-xs font-semibold rounded-md bg-indigo-600 text-white px-2.5 py-1 disabled:opacity-50" :disabled="copying === d.issue.key" @click="copy(d.issue)">
          {{ copying === d.issue.key ? 'กำลังดึงตั๋ว…' : 'คัดลอก prompt ออกแบบเคส' }}
        </button>
        <button class="text-xs rounded-md border border-slate-200 px-2.5 py-1 text-slate-600" @click="copyTitle(d.issue)">คัดลอกชื่อตั๋ว</button>
        <QaFollow :issue-key="d.issue.key" />
        <button class="text-xs text-slate-400 hover:text-slate-600" @click="emit('dismiss', d.issue.key)">ไม่ต้องมี</button>
      </template>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { PROJECT_COLOR } from './projectColor'
import QaFollow from './QaFollow.vue'
import { useToastStore } from '@renderer/stores/toast'
import { QA_PROJECTS, projectOf } from '@shared/qaplan'
import { designTitle } from '@shared/qacases'
import { designPrompt } from '@shared/qarounds'
import type { DesignItem, QaIssue } from '@shared/qaplan'

const props = defineProps<{ items: DesignItem[]; baseUrl: string; checks: Record<string, string> }>()
const emit = defineEmits<{ dismiss: [key: string]; tick: [key: string, done: boolean] }>()
const toast = useToastStore()
const copying = ref('')
const open = (key: string) => window.qaApi.openExternal(`${props.baseUrl}/browse/${key}`)

async function copyTitle(i: QaIssue) {
  await navigator.clipboard.writeText(designTitle(i))
  toast.show('คัดลอกชื่อตั๋วแล้ว', 'success', 2000)
}
async function copy(i: QaIssue) {
  copying.value = i.key
  try {
    const detail = await window.qaApi.getQaDetail(i.key).catch(() => undefined)
    await navigator.clipboard.writeText(designPrompt(i, detail, props.baseUrl))
    toast.show(`คัดลอก prompt ${i.key} แล้ว`, 'success', 2500)
  } catch (e) {
    toast.show(`คัดลอกไม่สำเร็จ: ${(e as Error).message}`, 'error', 4000)
  } finally {
    copying.value = ''
  }
}
</script>
