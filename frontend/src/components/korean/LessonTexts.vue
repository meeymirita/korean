<script setup lang="ts">
import { ref } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import type { LessonText } from '@/data/korean/lessons'

/**
 * Тексты к уроку: два отдельных блока, диалог (пузыри двух собеседников) и рассказ (абзац с нумерованными предложениями).
 * Читаешь по-корейски, перевод строки открывается нажатием, в заголовке блока «показать весь перевод».
 */
const props = defineProps<{ texts: LessonText[] }>()
const shown = ref<Set<string>>(new Set())
const key = (t: number, l: number) => `${t}:${l}`
const toggle = (k: string) => {
  const s = new Set(shown.value)
  if (!s.delete(k)) s.add(k)
  shown.value = s
}
const allOn = (t: number) => props.texts[t]!.lines.every((_, j) => shown.value.has(key(t, j)))
function toggleAll(t: number) {
  const s = new Set(shown.value)
  const on = allOn(t)
  props.texts[t]!.lines.forEach((_, j) => (on ? s.delete(key(t, j)) : s.add(key(t, j))))
  shown.value = s
}
/** тексты стоят в ряд, ряд листается вправо; вкладки сверху прокручивают к нужному */
const row = ref<HTMLElement | null>(null)
const cards: Array<HTMLElement | null> = []
const cur = ref(0)
const setCard = (el: Element | ComponentPublicInstance | null, i: number) => { cards[i] = el as HTMLElement | null }
function go(i: number) {
  const r = row.value
  const c = cards[i]
  if (r && c) r.scrollTo({ left: c.offsetLeft - r.offsetLeft, behavior: 'smooth' })
}
function onScroll() {
  const r = row.value
  if (!r) return
  const at = cards.map(c => Math.abs((c?.offsetLeft ?? 0) - r.offsetLeft - r.scrollLeft))
  cur.value = at.indexOf(Math.min(...at))
}
/** реплика диалога: кто говорит и сам текст */
const SPEAKER = /^([가나]): /
const who = (ko: string) => (SPEAKER.exec(ko)?.[1] === '나' ? 'b' : 'a')
const say = (s: string) => s.replace(SPEAKER, '').replace(/^[АБ]: /, '')
</script>

<template>
  <div v-if="texts.length" class="lt">
    <div class="tabs" role="tablist">
      <button v-for="(t, i) in texts" :key="t.title" type="button" role="tab" :class="[t.kind, { on: cur === i }]" :aria-selected="cur === i" @click="go(i)">{{ t.kind === 'dialog' ? 'Диалог' : 'Рассказ' }}</button>
      <span class="swipe">листай вправо →</span>
    </div>
    <div ref="row" class="row" @scroll.passive="onScroll">
    <section v-for="(t, i) in texts" :key="t.title" :ref="el => setCard(el, i)" class="text" :class="t.kind" :aria-label="t.title">
      <header>
        <span class="tag">{{ t.kind === 'dialog' ? 'Диалог' : 'Рассказ' }}</span>
        <h3>{{ t.title }}</h3>
        <button type="button" class="all" @click="toggleAll(i)">{{ allOn(i) ? 'скрыть перевод' : 'показать весь перевод' }}</button>
      </header>
      <p class="note">{{ t.note }}</p>
      <div class="lines">
        <button
          v-for="(l, j) in t.lines"
          :key="j"
          type="button"
          class="line"
          :class="[{ on: shown.has(key(i, j)) }, t.kind === 'dialog' ? 'who-' + who(l[0]) : '']"
          :aria-expanded="shown.has(key(i, j))"
          @click="toggle(key(i, j))"
        >
          <b v-if="t.kind === 'dialog'" class="av">{{ who(l[0]) === 'a' ? 'А' : 'Б' }}</b>
          <i v-else class="n">{{ j + 1 }}</i>
          <span class="body">
            <span class="ko">{{ say(l[0]) }}</span>
            <span class="fold" :aria-hidden="!shown.has(key(i, j))"><span class="inner"><span class="ru">{{ say(l[1]) }}</span></span></span>
          </span>
        </button>
      </div>
    </section>
    </div>
  </div>
</template>

<style scoped>
.lt { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.tabs { display: flex; align-items: center; gap: 8px; }
.tabs button { padding: 5px 14px; border: 1.5px solid transparent; border-radius: 999px; background: rgba(120, 110, 200, .1); color: #4a4f86; font: inherit; font-size: 13px; font-weight: 700; cursor: pointer; transition: background .15s, color .15s; }
.tabs button.dialog.on { background: #e86bc0; color: #fff; }
.tabs button.story.on { background: #4fb4d8; color: #fff; }
.swipe { margin-left: auto; font-size: 12px; color: #6b70a8; }
/* два текста в ряд: каждый на всю ширину, листаются вправо; отступы вокруг, чтобы тень карточки не обрезалась */
.row { display: flex; align-items: flex-start; gap: 16px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; margin: -6px -10px; padding: 6px 10px 26px; overscroll-behavior-x: contain; }
.row::-webkit-scrollbar { display: none; }
.text { flex: 0 0 100%; min-width: 0; scroll-snap-align: center; --ac: #e86bc0; --ad: #b83a92; --bg: linear-gradient(135deg, #fff1fa, #f6f0ff); display: flex; flex-direction: column; gap: 10px; padding: 18px 18px 14px; border: 1px solid color-mix(in srgb, var(--ac) 35%, transparent); border-radius: 22px; background: var(--bg); box-shadow: 0 8px 14px -12px var(--ad); }
.text.story { --ac: #4fb4d8; --ad: #2d86a8; --bg: linear-gradient(135deg, #eef8ff, #f3f0ff); }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.tag { padding: 3px 11px; border-radius: 999px; background: var(--ac); color: #fff; font-size: 11.5px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
h3 { margin: 0; font-size: 17px; color: #2a2358; }
.all { margin-left: auto; padding: 0; border: 0; background: none; color: var(--ad); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.all:hover { text-decoration: underline; }
.note { margin: 0; padding: 8px 12px; border-radius: 12px; background: rgba(255, 255, 255, .7); font-size: 13px; line-height: 1.5; color: #4a4f86; }
.lines { display: flex; flex-direction: column; gap: 8px; }
.line { display: flex; align-items: flex-start; gap: 10px; width: 100%; padding: 9px 12px; border: 1px solid transparent; border-radius: 16px; background: rgba(255, 255, 255, .85); color: inherit; font: inherit; text-align: left; cursor: pointer; transition: border-color .15s, box-shadow .15s, transform .15s; }
.line:hover { border-color: var(--ac); transform: translateY(-1px); box-shadow: 0 6px 14px -10px var(--ad); }
.line.on { border-color: var(--ac); }
.body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.ko { font-family: var(--ko); font-size: 17px; line-height: 1.5; word-break: keep-all; color: #1e2350; }
.ru { display: block; padding-top: 3px; font-size: 13.5px; line-height: 1.4; color: #5b5e8c; }
.av, .n { flex: none; display: grid; place-items: center; width: 26px; height: 26px; margin-top: 1px; border-radius: 50%; font-size: 12px; font-weight: 800; font-style: normal; }
.av { background: var(--ac); color: #fff; }
.n { background: rgba(79, 180, 216, .18); color: var(--ad); }
/* диалог: Б отвечает справа, другого цвета */
.dialog .line.who-a { width: 92%; align-self: flex-start; border-radius: 16px 16px 16px 5px; }
.dialog .line.who-b { width: 92%; align-self: flex-end; flex-direction: row-reverse; text-align: right; border-radius: 16px 16px 5px 16px; background: #eaf0ff; }
.dialog .line.who-b .av { background: #5f7fe0; }
.dialog .line.who-b:hover, .dialog .line.who-b.on { border-color: #5f7fe0; }
/* рассказ: сплошной текст, строки как абзацы с цифрой */
.story .line { border-radius: 12px; background: rgba(255, 255, 255, .7); }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .25s ease; }
.line.on .fold { grid-template-rows: 1fr; }
.inner { min-height: 0; overflow: hidden; }
@media (prefers-reduced-motion: reduce) { .fold { transition: none; } }
</style>
