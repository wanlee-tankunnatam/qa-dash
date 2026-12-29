<template>
  <span class="inline-flex flex-wrap items-center">
    <span v-if="item && mark" data-followed class="inline-flex flex-wrap items-center gap-1">
      <span class="text-[11px] font-semibold rounded px-1.5 py-0.5 bg-emerald-100 text-emerald-800">✓ ตามแล้ววันนี้</span>
      <select :value="item.team ?? 'Dev'" class="text-[11px] border border-slate-200 rounded px-1 py-0.5 bg-white" :aria-label="`รอใคร ${issueKey}`" @change="save(($event.target as HTMLSelectElement).value, mark.note)">
        <option v-for="t in WAIT_TEAMS" :key="t" :value="t">รอ {{ t }}</option>
      </select>
      <input
        :value="mark.note"
        class="text-[11px] border border-slate-200 rounded px-1.5 py-0.5 w-56 bg-white"
        placeholder="โน้ต (ไม่ใส่ก็ได้)"
        :aria-label="`โน้ตการตาม ${issueKey}`"
        @change="save(item.team ?? 'Dev', ($event.target as HTMLInputElement).value)"
      />
      <button class="text-[11px] text-slate-400 hover:underline" @click="undo">ยกเลิก</button>
    </span>
    <span v-else class="inline-flex flex-wrap items-center gap-1">
      <button class="text-xs rounded-md border border-amber-200 bg-amber-50 text-amber-800 px-2 py-0.5" @click="followUp">ตามแล้ว รอทีม</button>
      <template v-if="item">
        <span class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800">รอ {{ item.team ?? 'Dev' }}<template v-if="days"> มา {{ days }} วัน</template></span>
        <span v-if="last" class="text-[11px] text-amber-800 select-text">{{ shortDay(last.day) }} · {{ last.note || 'ตามแล้ว' }}</span>
        <button class="text-[11px] text-slate-400 hover:underline" @click="stop">เลิกรอ</button>
      </template>
    </span>
    <span v-if="item && Date.parse(item.issue.updated) > Date.parse(item.since)" class="ml-1 text-[11px] font-semibold rounded px-1.5 bg-sky-100 text-sky-800">มีความเคลื่อนไหว</span>
  </span>
</template>

<script setup lang="ts">
import { computed, inject } from 'vue'
import { WAIT_TEAMS, followedOn, followsOf, waitingDays } from '@shared/qaplan'
import { FOLLOW } from './follow'

const props = defineProps<{ issueKey: string }>()
const ctx = inject(FOLLOW)!
const item = computed(() => ctx.value.waiting[props.issueKey])
const mark = computed(() => item.value && followedOn(item.value, ctx.value.today))
const last = computed(() => item.value && followsOf(item.value).at(-1))
const days = computed(() => (item.value ? waitingDays(item.value.since, ctx.value.today) : 0))
const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

// หน้าโหลดใหม่จาก event ที่ main ส่งมา
const save = (team: string, note: string) => window.qaApi.setQaWaiting(props.issueKey, note, team)
const followUp = () => (item.value ? window.qaApi.followQaWaiting(props.issueKey, true) : save(WAIT_TEAMS[0], ''))
const stop = () => window.qaApi.setQaWaiting(props.issueKey, null)
// ยกเลิกเฉพาะของวันนี้ ถ้าไม่เคยตามวันอื่นเลยก็ถือว่าไม่ได้รอ
const undo = () =>
  followsOf(item.value!).length > 1 ? window.qaApi.followQaWaiting(props.issueKey, false) : stop()
</script>
