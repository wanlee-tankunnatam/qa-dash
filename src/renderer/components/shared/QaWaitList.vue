<template>
  <ul class="divide-y divide-slate-100 border border-amber-200 rounded-lg bg-white">
    <li v-for="w in items" :key="w.issue.key" class="flex flex-wrap items-center gap-2 px-3 py-2">
      <button class="font-mono text-xs text-indigo-600 hover:underline" @click="open(w.issue.key)">{{ w.issue.key }}</button>
      <span class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800">{{ waitingDays(w.since, today) ? `รอมา ${waitingDays(w.since, today)} วัน` : 'ตามวันนี้' }}</span>
      <span v-if="Date.parse(w.issue.updated) > Date.parse(w.since)" class="text-[11px] rounded px-1.5 bg-emerald-100 text-emerald-800 font-semibold">มีความเคลื่อนไหว</span>
      <span class="text-[11px] text-slate-400">{{ w.issue.status }}</span>
      <span class="flex-1 min-w-[12rem] text-sm text-slate-700 select-text">
        {{ w.issue.summary }}
        <span v-if="w.note" class="block text-xs text-amber-800">รอ: {{ w.note }}</span>
      </span>
      <button class="text-xs rounded-md border border-slate-200 px-2.5 py-1 text-slate-600" @click="resume(w.issue.key)">เลิกรอ เอากลับเข้าคิว</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { waitingDays } from '@shared/qaplan'
import type { WaitingItem } from '@shared/qaplan'

const props = defineProps<{ items: WaitingItem[]; baseUrl: string; today: string }>()
const open = (key: string) => window.qaApi.openExternal(`${props.baseUrl}/browse/${key}`)
const resume = (key: string) => window.qaApi.setQaWaiting(key, null)
</script>
