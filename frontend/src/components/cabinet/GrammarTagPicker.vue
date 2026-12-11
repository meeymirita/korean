<script setup lang="ts">
import { computed, ref } from 'vue'
import { passedGrammarTags } from '@/lib/grammarTags'
import { MAX_TAGS } from '@/lib/tags'

/** Теги-грамматики: все пройденные темы кнопками, нажатие ставит или снимает тег. Выбранные теги другого вида в списке остаются как есть. */
const props = defineProps<{ modelValue: string[] }>()
const emit = defineEmits<{ 'update:modelValue': [tags: string[]] }>()

const all = passedGrammarTags()
const q = ref('')
const shown = computed(() => {
  const w = q.value.trim().toLowerCase()
  return w ? all.filter(t => [t.ko, t.ru, t.tag].some(x => x.toLowerCase().includes(w))) : all
})
const full = computed(() => props.modelValue.length >= MAX_TAGS)
const on = (tag: string) => props.modelValue.includes(tag)
function toggle(tag: string) {
  if (on(tag)) emit('update:modelValue', props.modelValue.filter(x => x !== tag))
  else if (!full.value) emit('update:modelValue', [...props.modelValue, tag])
}
</script>

<template>
  <div class="gtp">
    <input v-model="q" class="gtp-q" type="search" placeholder="Найти грамматику…" aria-label="Найти грамматику" />
    <div class="gtp-list" role="group" aria-label="Пройденная грамматика">
      <button v-for="t in shown" :key="t.tag" type="button" class="gtp-chip" :class="{ on: on(t.tag) }" :aria-pressed="on(t.tag)" :disabled="!on(t.tag) && full" :title="t.ru" @click="toggle(t.tag)">{{ t.ko }}</button>
      <p v-if="!shown.length" class="gtp-none">Такой пройденной грамматики нет.</p>
    </div>
    <small v-if="full" class="gtp-note">Тегов уже {{ MAX_TAGS }}: больше нельзя.</small>
  </div>
</template>

<style scoped>
.gtp { display: flex; flex-direction: column; gap: 8px; }
.gtp .gtp-q { flex: none; box-sizing: border-box; width: 100%; padding: 8px 14px; font: inherit; font-size: 14px; color: inherit; background: #fff; border: 1px solid var(--line, #ddd); border-radius: 99px; outline: none; }
.gtp .gtp-q:focus { border-color: var(--accent, #8f7cf0); }
.gtp-list { display: flex; flex-wrap: wrap; gap: 6px; max-height: 190px; overflow-y: auto; padding: 2px; }
.gtp .gtp-chip { padding: 5px 12px; font: inherit; font-size: 13.5px; font-weight: 600; color: var(--ink, #20265c); background: #fff; border: 1px solid var(--line, #ddd); border-radius: 99px; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }
.gtp .gtp-chip:hover:not(:disabled) { border-color: var(--accent, #8f7cf0); }
.gtp .gtp-chip.on { color: #fff; background: linear-gradient(100deg, #e86bc0, #d64da9); border-color: transparent; }
.gtp .gtp-chip:disabled { opacity: .45; cursor: default; }
.gtp-none { margin: 4px; font-size: 13.5px; color: var(--muted, #777); }
.gtp-note { color: var(--muted, #777); }
</style>
