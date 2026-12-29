<template>
  <ul class="divide-y divide-slate-100 border border-amber-200 rounded-lg bg-white">
    <li v-for="w in items" :key="w.issue.key" class="px-3 py-2 space-y-1 has-[[data-followed]]:bg-emerald-50/60">
      <div class="flex flex-wrap items-center gap-2">
        <button class="font-mono text-xs text-indigo-600 hover:underline" @click="open(w.issue.key)">{{ w.issue.key }}</button>
        <span class="text-[11px] text-slate-400">{{ w.issue.status }}</span>
      </div>
      <p class="text-sm text-slate-700 select-text">{{ w.issue.summary }}</p>
      <QaFollow :issue-key="w.issue.key" />
    </li>
  </ul>
</template>

<script setup lang="ts">
import QaFollow from './QaFollow.vue'
import type { WaitingItem } from '@shared/qaplan'

const props = defineProps<{ items: WaitingItem[]; baseUrl: string }>()
const open = (key: string) => window.qaApi.openExternal(`${props.baseUrl}/browse/${key}`)
</script>
