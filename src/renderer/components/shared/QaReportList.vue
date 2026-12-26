<template>
  <ul class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
    <li v-for="r in reports" :key="r.url" class="flex items-center gap-3 px-3 py-2">
      <div class="flex-1 min-w-0">
        <p class="text-sm text-slate-700 select-text">{{ r.title }}</p>
        <p class="text-[11px] text-slate-400">{{ r.project }} · {{ r.updated }}</p>
      </div>
      <span class="text-xs font-semibold text-slate-700 shrink-0">เหลือ {{ r.untested }}/{{ r.total }}</span>
      <span v-if="r.fail" class="text-xs text-rose-600 shrink-0">ไม่ผ่าน {{ r.fail }}</span>
      <span v-if="r.blocked" class="text-xs text-violet-600 shrink-0">พัก/บล็อก {{ r.blocked }}</span>
      <button class="text-xs text-indigo-600 hover:underline shrink-0" @click="open(r.url)">เปิดรายงาน</button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { CaseReport } from '@shared/qacases'

defineProps<{ reports: CaseReport[] }>()
const open = (url: string) => window.qaApi.openExternal(url)
</script>
