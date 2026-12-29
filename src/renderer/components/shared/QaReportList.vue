<template>
  <ul class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
    <li v-for="r in reports" :key="r.url" class="flex items-center gap-3 px-3 py-2">
      <input
        v-if="checks"
        type="checkbox"
        class="w-4 h-4 accent-emerald-600 shrink-0"
        :checked="!!checks[`report:${r.url}`]"
        :aria-label="`ทำแล้ว ${r.title}`"
        @change="emit('tick', `report:${r.url}`, ($event.target as HTMLInputElement).checked)"
      />
      <div class="flex-1 min-w-0">
        <p class="text-sm select-text" :class="checks?.[`report:${r.url}`] ? 'line-through text-slate-300' : 'text-slate-700'">{{ r.title }}</p>
        <p class="text-[11px] text-slate-400">
          {{ r.project }} · {{ r.updated }}
          <span v-if="r.ticket === ''" class="ml-1 rounded px-1.5 bg-rose-50 text-rose-700 font-semibold">ยังไม่มีตั๋ว</span>
          <template v-else-if="r.ticket">
            <span class="ml-1 rounded px-1.5 bg-emerald-50 text-emerald-700 font-semibold">มี task แล้ว</span>
            <button v-if="baseUrl" class="ml-1 font-mono text-indigo-600 hover:underline" @click="open(`${baseUrl}/browse/${r.ticket}`)">{{ r.ticket }}</button>
            <span v-else class="ml-1 font-mono">{{ r.ticket }}</span>
            <span v-if="r.ticketStatus" class="ml-1">· {{ r.ticketStatus }} · {{ r.ticketAssignee === '-' ? 'ยังไม่มีผู้รับผิดชอบ' : r.ticketAssignee }}</span>
          </template>
        </p>
      </div>
      <span class="text-xs font-semibold text-slate-700 shrink-0">เหลือ {{ r.untested }}/{{ r.total }}</span>
      <span v-if="r.fail" class="text-xs text-rose-600 shrink-0">ไม่ผ่าน {{ r.fail }}</span>
      <span v-if="r.blocked" class="text-xs text-violet-600 shrink-0">พัก/บล็อก {{ r.blocked }}</span>
      <button class="text-xs text-indigo-600 hover:underline shrink-0" @click="open(r.url)">เปิดรายงาน</button>
      <template v-if="noTicket">
        <button class="text-xs rounded-md bg-indigo-600 text-white px-2.5 py-1 shrink-0" @click="emit('copy', r)">คัดลอกชื่อตั๋ว</button>
        <button class="text-xs text-slate-400 hover:text-slate-600 shrink-0" @click="emit('dismiss', r.url)">ไม่ต้องมี</button>
      </template>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { CaseReport } from '@shared/qacases'

// checks = มีช่องติ๊ก "ทำแล้ว"
defineProps<{ reports: CaseReport[]; noTicket?: boolean; checks?: Record<string, string>; baseUrl?: string }>()
const emit = defineEmits<{ copy: [report: CaseReport]; dismiss: [url: string]; tick: [key: string, done: boolean] }>()
const open = (url: string) => window.qaApi.openExternal(url)
</script>
