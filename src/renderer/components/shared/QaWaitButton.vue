<template>
  <span class="inline-flex items-center gap-1">
    <template v-if="editing">
      <input
        ref="input"
        v-model="note"
        class="text-xs border border-slate-300 rounded-md px-2 py-1 w-56"
        placeholder="รออะไร จากใคร"
        :aria-label="`รออะไร ${issueKey}`"
        @keydown.enter="save"
        @keydown.esc="editing = false"
      />
      <button class="text-xs rounded-md bg-amber-500 text-white px-2 py-1" @click="save">บันทึก</button>
      <button class="text-xs text-slate-400" @click="editing = false">ยกเลิก</button>
    </template>
    <button v-else class="text-xs rounded-md border border-amber-200 bg-amber-50 text-amber-800 px-2 py-0.5" @click="start">รอ dev</button>
  </span>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'

const props = defineProps<{ issueKey: string }>()
const editing = ref(false)
const note = ref('')
const input = ref<HTMLInputElement | null>(null)

async function start() {
  editing.value = true
  await nextTick()
  input.value?.focus()
}
async function save() {
  await window.qaApi.setQaWaiting(props.issueKey, note.value) // หน้าโหลดใหม่จาก event ที่ main ส่งมา
  editing.value = false
  note.value = ''
}
</script>
