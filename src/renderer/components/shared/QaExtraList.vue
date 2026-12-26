<template>
  <div class="space-y-1.5">
    <h3 class="text-sm font-semibold text-slate-700">งานอื่น ๆ · {{ tasks.length }}</h3>
    <ul v-if="tasks.length" class="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
      <li v-for="t in tasks" :key="t.id" class="flex items-center gap-3 px-3 py-2">
        <input type="checkbox" class="w-4 h-4 accent-emerald-600" :checked="t.done" :aria-label="`ทำแล้ว ${t.text}`"
          @change="emit('action', { type: 'tick', id: t.id, done: ($event.target as HTMLInputElement).checked })" />
        <span class="flex-1 min-w-0 text-sm break-words select-text" :class="t.done ? 'line-through text-slate-400' : 'text-slate-700'">{{ t.text }}</span>
        <span v-if="t.day !== day" class="text-[11px] rounded px-1.5 bg-amber-100 text-amber-800 shrink-0">ของวันที่ {{ short(t.day) }}</span>
        <button class="text-xs text-slate-400 hover:text-rose-600 shrink-0" :aria-label="`ลบ ${t.text}`" @click="emit('action', { type: 'remove', id: t.id })">ลบ</button>
      </li>
    </ul>
    <form class="flex gap-2" @submit.prevent="add">
      <input v-model="text" type="text" maxlength="300" :placeholder="placeholder"
        class="flex-1 text-sm border border-slate-200 rounded-md px-3 py-1.5 bg-white" />
      <button class="text-xs font-semibold rounded-md bg-indigo-600 text-white px-3">เพิ่มงาน</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { ExtraAction, ExtraTask } from '@shared/qaplan'

const props = defineProps<{ tasks: ExtraTask[]; day: string; placeholder: string }>()
const emit = defineEmits<{ action: [action: ExtraAction] }>()
const text = ref('')
const short = (ymd: string) => new Date(`${ymd}T12:00:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })

function add() {
  if (!text.value.trim()) return
  emit('action', { type: 'add', day: props.day, text: text.value })
  text.value = ''
}
</script>
