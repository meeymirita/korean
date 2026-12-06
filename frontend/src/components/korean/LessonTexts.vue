<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LessonText } from '@/data/korean/lessons'

/**
 * Тексты к уроку (диалоги и рассказы): читаешь по-корейски, перевод строки открывается нажатием, «показать весь перевод» открывает всё.
 * Справа от урока на широком экране, под ним на узком.
 */
const props = defineProps<{ texts: LessonText[] }>()
const shown = ref<Set<string>>(new Set())
const key = (t: number, l: number) => `${t}:${l}`
const toggle = (k: string) => {
  const s = new Set(shown.value)
  if (!s.delete(k)) s.add(k)
  shown.value = s
}
const total = computed(() => props.texts.reduce((n, t) => n + t.lines.length, 0))
const all = computed(() => shown.value.size >= total.value)
function toggleAll() {
  shown.value = all.value ? new Set() : new Set(props.texts.flatMap((t, i) => t.lines.map((_, j) => key(i, j))))
}
</script>

<template>
  <aside v-if="texts.length" class="lt" aria-label="Тексты к уроку">
    <div class="head">
      <h3>Тексты</h3>
      <button type="button" class="all" @click="toggleAll">{{ all ? 'скрыть перевод' : 'показать весь перевод' }}</button>
    </div>
    <p class="hint">Читай по-корейски, а перевод строки открывается нажатием.</p>
    <section v-for="(t, i) in texts" :key="t.title" class="text">
      <h4>{{ t.title }}</h4>
      <p class="note">{{ t.note }}</p>
      <button v-for="(l, j) in t.lines" :key="j" type="button" class="line" :class="{ on: shown.has(key(i, j)) }" :aria-expanded="shown.has(key(i, j))" @click="toggle(key(i, j))">
        <span class="ko">{{ l[0] }}</span>
        <span class="fold" :aria-hidden="!shown.has(key(i, j))"><span class="inner"><span class="ru">{{ l[1] }}</span></span></span>
      </button>
    </section>
  </aside>
</template>

<style scoped>
.lt { display: flex; flex-direction: column; gap: 10px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); }
.head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.head h3 { margin: 0; font-size: 14px; letter-spacing: .03em; color: var(--muted); }
.all { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.all:hover { text-decoration: underline; }
.hint { margin: 0; font-size: 13px; color: var(--muted); }
.text { display: flex; flex-direction: column; gap: 2px; padding-top: 10px; border-top: 1px dashed var(--line); }
.text h4 { margin: 0; font-size: 16px; }
.note { margin: 0 0 6px; font-size: 13px; line-height: 1.45; color: var(--muted); }
.line { display: flex; flex-direction: column; width: 100%; padding: 6px 8px; border: 0; border-radius: 10px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: background .15s; }
.line:hover, .line.on { background: rgba(125, 100, 200, .08); }
.ko { font-family: var(--ko); font-size: 17px; line-height: 1.45; word-break: keep-all; }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .25s ease; }
.line.on .fold { grid-template-rows: 1fr; }
.inner { min-height: 0; overflow: hidden; }
.ru { display: block; padding-top: 2px; font-size: 13.5px; line-height: 1.4; color: var(--muted); }
@media (prefers-reduced-motion: reduce) { .fold { transition: none; } }
</style>
