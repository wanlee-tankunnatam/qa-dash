<template>
  <div class="space-y-3">
    <p v-if="!rounds.length" class="text-xs text-slate-400">ไม่มีรายการ</p>
    <section v-for="r in rounds" :key="r.id + r.issues[0].key" class="rounded-lg border border-indigo-200 overflow-hidden">
      <header class="flex flex-wrap items-center gap-2 bg-indigo-50 px-3 py-2">
        <span class="font-mono text-xs text-indigo-700 bg-white rounded px-1.5">{{ r.id }}</span>
        <span class="text-[11px] font-bold rounded px-1.5" :class="PROJECT_COLOR[r.project]">{{ QA_PROJECTS[r.project] }}</span>
        <h3 class="flex-1 min-w-0 text-sm font-semibold text-slate-800 select-text">{{ r.title }}</h3>
        <span class="text-xs text-slate-500">{{ r.issues.length }} ใบ</span>
        <button class="text-xs font-semibold rounded-md bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 disabled:opacity-50" :disabled="copying === r.id" @click="copy(r)">
          {{ copying === r.id ? 'กำลังดึงตั๋ว…' : 'คัดลอก prompt รอบนี้' }}
        </button>
      </header>
      <div class="p-2 space-y-2">
        <details v-if="r.curated" class="text-xs text-slate-600">
          <summary class="cursor-pointer text-indigo-600">การเตรียม ขั้นตอน และหมายเหตุ<template v-if="r.curated.acct"> · บัญชี: {{ r.curated.acct }}</template></summary>
          <div class="mt-1 bg-slate-50 rounded p-2 space-y-1 select-text">
            <template v-if="r.curated.setup?.length">
              <p class="font-semibold">เตรียมครั้งเดียว</p>
              <ul class="list-disc pl-5"><li v-for="s in r.curated.setup" :key="s">{{ s }}</li></ul>
            </template>
            <template v-if="r.curated.steps?.length">
              <p class="font-semibold">ขั้นตอน</p>
              <ol class="list-decimal pl-5"><li v-for="s in stepsFor(r.curated.steps, r.issues.map((i) => i.key))" :key="s">{{ s }}</li></ol>
            </template>
            <p v-if="r.curated.note"><b>หมายเหตุ:</b> {{ r.curated.note }}</p>
          </div>
        </details>
        <p v-if="r.others.length" class="text-xs text-amber-700 select-text">ทำต่อกันได้ (รอบเดียวกัน ยังไม่อยู่ในรายการนี้): {{ r.others.join(', ') }}</p>
        <QaTicketList v-bind="shared" :issues="r.issues" :tickable="tickable" :show-day="showDay" @tick="(k, d) => emit('tick', k, d)" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import QaTicketList from './QaTicketList.vue'
import { PROJECT_COLOR } from './projectColor'
import { useToastStore } from '@renderer/stores/toast'
import { QA_PROJECTS } from '@shared/qaplan'
import { roundPrompt, stepsFor } from '@shared/qarounds'
import type { TestRound } from '@shared/qarounds'
import type { PlanItem, QaDetail } from '@shared/qaplan'

const props = defineProps<{
  rounds: TestRound[]
  shared: { plan: Record<string, PlanItem>; ticked: Record<string, string>; fresh: Set<string>; baseUrl: string }
  results?: Record<string, string>
  tickable?: boolean
  showDay?: boolean
}>()
const emit = defineEmits<{ tick: [key: string, done: boolean] }>()
const toast = useToastStore()
const copying = ref('')

async function copy(r: TestRound) {
  copying.value = r.id
  try {
    const details: Record<string, QaDetail> = {}
    await Promise.all(
      r.issues.map(async (i) => {
        try {
          details[i.key] = await window.qaApi.getQaDetail(i.key)
        } catch {
          // roundPrompt บอกให้เปิดตั๋วเอง
        }
      })
    )
    await navigator.clipboard.writeText(roundPrompt(r, details, props.shared.baseUrl, props.results))
    const failed = r.issues.length - Object.keys(details).length
    toast.show(failed ? `คัดลอก prompt ${r.id} แล้ว · ดึงรายละเอียดไม่ได้ ${failed} ใบ` : `คัดลอก prompt ${r.id} แล้ว`, 'success', 2500)
  } catch (e) {
    toast.show(`คัดลอกไม่สำเร็จ: ${(e as Error).message}`, 'error', 4000)
  } finally {
    copying.value = ''
  }
}
</script>
