<template>
  <ul class="divide-y divide-slate-100 border border-amber-200 rounded-lg bg-white">
    <li v-for="w in items" :key="w.issue.key" class="px-3 py-2 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <button class="font-mono text-xs text-indigo-600 hover:underline" @click="open(w.issue.key)">{{ w.issue.key }}</button>
        <span class="text-[11px] rounded px-1.5 bg-slate-100 text-slate-600">รอ {{ w.team ?? 'Dev' }}</span>
        <span v-if="followedOn(w, today)" class="text-[11px] rounded px-1.5 bg-emerald-100 text-emerald-800 font-semibold">✓ ตามแล้ววันนี้</span>
        <span v-else class="text-[11px] rounded px-1.5 bg-rose-100 text-rose-700 font-semibold">ต้องตามวันนี้</span>
        <span v-if="waitingDays(w.since, today)" class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800">รอมา {{ waitingDays(w.since, today) }} วัน</span>
        <span v-if="Date.parse(w.issue.updated) > Date.parse(w.since)" class="text-[11px] rounded px-1.5 bg-sky-100 text-sky-800 font-semibold">มีความเคลื่อนไหว</span>
        <span class="text-[11px] text-slate-400">{{ w.issue.status }}</span>
        <button class="ml-auto text-xs rounded-md border border-slate-200 px-2.5 py-1 text-slate-600" @click="resume(w.issue.key)">เลิกรอ เอากลับเข้าคิว</button>
      </div>
      <p class="text-sm text-slate-700 select-text">{{ w.issue.summary }}</p>
      <p v-for="f in followsOf(w).slice(-3)" :key="f.day" class="text-xs text-amber-800 select-text">{{ shortDay(f.day) }} · {{ f.note || 'ตามแล้ว' }}</p>
      <div v-if="followedOn(w, today)">
        <button class="text-[11px] text-slate-400 hover:underline" @click="follow(w.issue.key, false)">ยกเลิกการตามของวันนี้</button>
      </div>
      <div v-else class="flex flex-wrap items-center gap-2">
        <input
          v-model="notes[w.issue.key]"
          class="text-xs border border-slate-300 rounded-md px-2 py-1 flex-1 min-w-[14rem]"
          placeholder="วันนี้ตามแล้ว ได้คำตอบว่าอะไร (ไม่ใส่ก็ได้)"
          :aria-label="`ผลการตาม ${w.issue.key}`"
          @keydown.enter="follow(w.issue.key, true)"
        />
        <button class="text-xs font-semibold rounded-md bg-emerald-600 text-white px-2.5 py-1" @click="follow(w.issue.key, true)">ตามแล้ววันนี้</button>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { reactive } from 'vue'
import { followedOn, followsOf, waitingDays } from '@shared/qaplan'
import type { WaitingItem } from '@shared/qaplan'

const props = defineProps<{ items: WaitingItem[]; baseUrl: string; today: string }>()
const notes = reactive<Record<string, string>>({})
const open = (key: string) => window.qaApi.openExternal(`${props.baseUrl}/browse/${key}`)
const resume = (key: string) => window.qaApi.setQaWaiting(key, null)
const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
async function follow(key: string, on: boolean) {
  await window.qaApi.followQaWaiting(key, on, notes[key])
  delete notes[key]
}
</script>
