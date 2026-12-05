<script setup lang="ts">
import SyllableWord from '@/components/korean/SyllableWord.vue'
import { SYL_BUILD, SYL_MAIN, SYL_MORE, SYL_SKIP, SYL_TRAPS, SYL_TRAPS_MORE } from '@/data/korean/root-syllables'

/** Содержимое листа «Корневые слоги»: одно и то же на экране и в печатной копии (`print`: слова не нажимаются). */
defineProps<{ print?: boolean }>()
</script>

<template>
  <div class="rsyl" :class="{ 'rsyl-is-print': print }">
    <p class="rsyl-lead">
      Многие корейские слова собраны из слогов с постоянным смыслом: <b>학</b> всегда про учёбу (학생, 학교, 방학), <b>실</b> про комнату (교실, 화장실).
      Зная слог, новое слово можно угадать по знакомым частям. Внутри слов нужный слог <b class="rsyl-mark">выделен цветом</b>; под словом его перевод из твоего словаря.
      <template v-if="!print">Нажми на слово: откроется его окно.</template>
    </p>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Как слово собирается из слогов</h2>
      <div class="rsyl-build">
        <div v-for="b in SYL_BUILD" :key="b.k" class="rsyl-eq">
          <template v-for="(p, i) in b.parts" :key="p[0]">
            <span v-if="i" class="rsyl-op">+</span>
            <span class="rsyl-part"><span class="rsyl-pk">{{ p[0] }}</span><small>{{ p[1] }}</small></span>
          </template>
          <span class="rsyl-op">=</span>
          <span class="rsyl-res"><SyllableWord :entry="b.k" :print="print" /></span>
        </div>
      </div>
    </section>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Главные слоги</h2>
      <p class="rsyl-sub">Самые частые: с них стоит начать.</p>
      <div class="rsyl-rows">
        <div v-for="r in SYL_MAIN" :key="r.s" class="rsyl-row">
          <div class="rsyl-tile">{{ r.s }}</div>
          <div class="rsyl-mean">{{ r.m }}</div>
          <div class="rsyl-words"><SyllableWord v-for="w in r.w" :key="w" :entry="w" :hl="r.s" :print="print" /></div>
        </div>
      </div>
    </section>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Ловушки: один слог, разные значения</h2>
      <p class="rsyl-sub">Смотри на всё слово целиком, а не на слог: один и тот же слог в разных словах значит разное.</p>
      <div class="rsyl-rows">
        <div v-for="t in SYL_TRAPS" :key="t.s" class="rsyl-row rsyl-trap">
          <div class="rsyl-tile warn">{{ t.s }}</div>
          <div class="rsyl-groups">
            <div v-for="g in t.m" :key="g.m" class="rsyl-group">
              <div class="rsyl-gm">{{ g.m }}</div>
              <div class="rsyl-words"><SyllableWord v-for="w in g.w" :key="w" :entry="w" :hl="t.s" :print="print" /></div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Ещё полезные слоги</h2>
      <div class="rsyl-rows">
        <div v-for="r in SYL_MORE" :key="r.s" class="rsyl-row">
          <div class="rsyl-tile">{{ r.s }}</div>
          <div class="rsyl-mean">{{ r.m }}</div>
          <div class="rsyl-words"><SyllableWord v-for="w in r.w" :key="w" :entry="w" :hl="r.s" :print="print" /></div>
        </div>
      </div>
    </section>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Ещё ловушки</h2>
      <div class="rsyl-rows">
        <div v-for="t in SYL_TRAPS_MORE" :key="t.s" class="rsyl-row rsyl-trap">
          <div class="rsyl-tile warn">{{ t.s }}</div>
          <div class="rsyl-groups">
            <div v-for="g in t.m" :key="g.m" class="rsyl-group">
              <div class="rsyl-gm">{{ g.m }}</div>
              <div class="rsyl-words"><SyllableWord v-for="w in g.w" :key="w" :entry="w" :hl="t.s" :print="print" /></div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="rsyl-sec">
      <h2 class="rsyl-h">Сложные или пока не нужные: просто знать</h2>
      <p class="rsyl-sub">У этих слогов слишком много значений или их нет. Запоминай слова целиком.</p>
      <div class="rsyl-rows">
        <div v-for="r in SYL_SKIP" :key="r.s + r.note" class="rsyl-row rsyl-skip">
          <div class="rsyl-tile mute">{{ r.s }}</div>
          <div class="rsyl-mean">{{ r.note }}</div>
          <div class="rsyl-words"><SyllableWord v-for="w in r.w" :key="w" :entry="w" :hl="r.s" :print="print" /></div>
        </div>
      </div>
    </section>

    <p class="rsyl-end">
      Достаточно знать значение слога: тогда новые слова угадываются по знакомым частям.
      Слова с пунктирной рамкой пока не внесены в словарь сайта, они даны для примера; остальные взяты из твоего словаря.
    </p>
  </div>
</template>

<style>
.rsyl { --rsyl-ink: #2a2a45; --rsyl-muted: #6b6b88; --rsyl-pink: #d64da9; --rsyl-violet: #6c5bd6; --rsyl-line: rgba(143, 124, 240, .28); --rsyl-ko: 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif;
  color: var(--rsyl-ink); font-size: 15px; line-height: 1.45; word-break: keep-all; }
.rsyl-lead { margin: 0 0 6px; padding: 14px 18px; border-radius: 16px; background: linear-gradient(100deg, #fff1fa, #eff1ff); border: 1px solid var(--rsyl-line); }
.rsyl-lead b { font-family: var(--rsyl-ko); color: var(--rsyl-pink); }
.rsyl-lead .rsyl-mark { font-family: inherit; }
.rsyl-sec { margin-top: 26px; }
.rsyl-h { margin: 0; font-family: inherit; font-size: 22px; font-weight: 700; color: var(--rsyl-ink); }
.rsyl-h::before { content: ''; display: inline-block; width: 10px; height: 10px; margin-right: 10px; border-radius: 50%; background: linear-gradient(135deg, #e86bc0, #8f7cf0); vertical-align: middle; }
.rsyl-sub { margin: 4px 0 0; font-size: 13.5px; color: var(--rsyl-muted); }
.rsyl-rows { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.rsyl-row { display: grid; grid-template-columns: 74px 150px 1fr; align-items: center; gap: 4px 16px; padding: 10px 14px 10px 10px; background: rgba(255, 255, 255, .78); border: 1px solid #fff; border-radius: 18px; box-shadow: 0 8px 20px -16px rgba(80, 70, 160, .5); }
.rsyl-trap { grid-template-columns: 74px 1fr; align-items: start; }
.rsyl-skip { grid-template-columns: 74px 190px 1fr; }
.rsyl-tile { display: grid; place-items: center; min-height: 58px; padding: 0 6px; border-radius: 16px; font-family: var(--rsyl-ko); font-size: 30px; font-weight: 700; color: #fff; background: linear-gradient(135deg, #e86bc0, #8f7cf0); white-space: nowrap; }
.rsyl-tile.warn { background: linear-gradient(135deg, #ffb26b, #f0708f); }
.rsyl-tile.mute { background: linear-gradient(135deg, #b9b7d6, #9c9abf); font-size: 26px; }
.rsyl-mean { font-size: 15px; font-weight: 600; }
.rsyl-skip .rsyl-mean { font-size: 13px; font-weight: 500; color: var(--rsyl-muted); }
.rsyl-words { display: flex; flex-wrap: wrap; gap: 6px 8px; }
.rsyl-groups { display: flex; flex-direction: column; gap: 8px; }
.rsyl-group { display: grid; grid-template-columns: 150px 1fr; gap: 4px 16px; align-items: start; }
.rsyl-gm { padding-top: 4px; font-size: 14px; font-weight: 700; color: #c4572f; }
/* слово: корейский сверху, перевод и пометка под ним */
.rsyl-w { display: inline-flex; flex-direction: column; gap: 0; padding: 4px 10px 5px; font: inherit; color: inherit; text-align: left; background: #fff; border: 1px solid var(--rsyl-line); border-radius: 12px; }
.rsyl-w.btn { cursor: pointer; transition: transform .15s, box-shadow .15s, border-color .15s; }
.rsyl-w.btn:hover, .rsyl-w.btn:focus-visible { transform: translateY(-2px); border-color: var(--rsyl-pink); box-shadow: 0 8px 16px -10px rgba(214, 77, 169, .6); outline: none; }
.rsyl-w.ext { background: transparent; border-style: dashed; }
.rsyl-ko { font-family: var(--rsyl-ko); font-size: 18px; font-weight: 700; line-height: 1.25; }
.rsyl-ko b { color: var(--rsyl-pink); }
.rsyl-ru { font-size: 12.5px; line-height: 1.25; color: var(--rsyl-muted); }
.rsyl-note { font-size: 11.5px; line-height: 1.25; font-weight: 600; color: var(--rsyl-violet); }
/* сборка слова: часть + часть = слово */
.rsyl-build { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 10px; margin-top: 12px; }
.rsyl-eq { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 10px 14px; background: rgba(255, 255, 255, .78); border: 1px solid #fff; border-radius: 18px; box-shadow: 0 8px 20px -16px rgba(80, 70, 160, .5); }
.rsyl-part { display: inline-flex; flex-direction: column; align-items: center; padding: 3px 12px 4px; border-radius: 12px; background: rgba(143, 124, 240, .13); }
.rsyl-pk { font-family: var(--rsyl-ko); font-size: 19px; font-weight: 700; color: var(--rsyl-violet); }
.rsyl-part small { font-size: 11.5px; color: var(--rsyl-muted); }
.rsyl-op { font-size: 18px; font-weight: 700; color: var(--rsyl-muted); }
.rsyl-res .rsyl-w { background: linear-gradient(100deg, #fff1fa, #fff); border-color: #e86bc0; }
.rsyl-end { margin: 24px 0 0; padding: 12px 16px; border-radius: 14px; background: rgba(143, 124, 240, .1); font-size: 13.5px; color: var(--rsyl-muted); }

@media screen and (max-width: 760px) {
  .rsyl-row, .rsyl-skip { grid-template-columns: 62px 1fr; }
  .rsyl-row .rsyl-words, .rsyl-trap .rsyl-groups { grid-column: 1 / -1; }
  .rsyl-tile { min-height: 48px; font-size: 26px; }
  .rsyl-group { grid-template-columns: 1fr; }
  .rsyl-build { grid-template-columns: 1fr; }
}

/* печатная копия (кнопка «Печать / PDF»): на экране скрыта, при печати остаётся только она */
.rsyl-print { display: none; }
@media print {
  @page { size: A4; margin: 11mm 10mm; }
  html, body { height: auto !important; overflow: visible !important; background: #fff !important; }
  body > *:not(.rsyl-print) { display: none !important; }
  /* другие печатные листы сайта (TypingQuiz, AnalyticsPanel) прячут body * через visibility: возвращаем видимость нашему */
  .rsyl-print, .rsyl-print * { visibility: visible !important; }
  .rsyl-print { display: block !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .rsyl-print .rsyl { font-size: 10pt; line-height: 1.35; }
  .rsyl-print .rsyl-print-title { margin: 0 0 6px; font-size: 20pt; font-weight: 700; }
  .rsyl-print .rsyl-print-title span { color: #d64da9; }
  .rsyl-print .rsyl-print-sub { margin: 0 0 8px; font-size: 9.5pt; color: #6b6b88; }
  .rsyl-print .rsyl-lead { padding: 8px 12px; font-size: 9.5pt; border-radius: 10px; }
  .rsyl-print .rsyl-sec { margin-top: 14px; }
  .rsyl-print .rsyl-h { font-size: 13pt; break-after: avoid; }
  .rsyl-print .rsyl-sub { font-size: 9pt; break-after: avoid; }
  .rsyl-print .rsyl-rows { gap: 4px; margin-top: 7px; }
  .rsyl-print .rsyl-row, .rsyl-print .rsyl-eq { box-shadow: none; border: 1px solid #ddd9ee; background: #fff; break-inside: avoid; padding: 5px 8px 5px 6px; border-radius: 10px; }
  .rsyl-print .rsyl-row { grid-template-columns: 46px 100px 1fr; gap: 2px 10px; }
  .rsyl-print .rsyl-trap { grid-template-columns: 46px 1fr; }
  .rsyl-print .rsyl-skip { grid-template-columns: 46px 130px 1fr; }
  .rsyl-print .rsyl-tile { min-height: 34px; border-radius: 10px; font-size: 18pt; }
  .rsyl-print .rsyl-mean { font-size: 10pt; }
  .rsyl-print .rsyl-skip .rsyl-mean { font-size: 8.5pt; }
  .rsyl-print .rsyl-group { grid-template-columns: 100px 1fr; gap: 2px 10px; }
  .rsyl-print .rsyl-gm { padding-top: 2px; font-size: 9pt; }
  .rsyl-print .rsyl-words { gap: 3px 5px; }
  .rsyl-print .rsyl-w { padding: 1px 6px 2px; border-radius: 7px; }
  .rsyl-print .rsyl-ko { font-size: 11.5pt; }
  .rsyl-print .rsyl-ru, .rsyl-print .rsyl-note { font-size: 7.5pt; }
  .rsyl-print .rsyl-build { grid-template-columns: 1fr 1fr; gap: 5px; margin-top: 7px; }
  .rsyl-print .rsyl-eq { gap: 3px 5px; }
  .rsyl-print .rsyl-pk { font-size: 12pt; }
  .rsyl-print .rsyl-part { padding: 1px 7px 2px; border-radius: 8px; }
  .rsyl-print .rsyl-part small { font-size: 7.5pt; }
  .rsyl-print .rsyl-op { font-size: 11pt; }
  .rsyl-print .rsyl-end { margin-top: 12px; padding: 7px 10px; font-size: 8.5pt; }
}
</style>
