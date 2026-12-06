<script setup lang="ts">
import SyllableWord from '@/components/korean/SyllableWord.vue'
import { SYL_BUILD, SYL_MAIN, SYL_MORE, SYL_SKIP, SYL_TRAPS, SYL_TRAPS_MORE } from '@/data/korean/root-syllables'

/** Содержимое листа «Корневые слоги»: одно и то же на экране и в печатной копии (`print`: слова не нажимаются). */
defineProps<{ print?: boolean }>()

/** разделы листа: у каждого своя таблица (обычные строки, ловушки с группами значений, «просто знать» со словами и пометкой) */
const SECTIONS = [
  { id: 'main', h: 'Главные слоги', sub: 'Самые частые: с них стоит начать.', kind: 'rows', rows: SYL_MAIN.map(r => ({ s: r.s, m: r.m, w: r.w })) },
  { id: 'traps', h: 'Ловушки: один слог, разные значения', sub: 'Смотри на всё слово целиком, а не на слог: один и тот же слог в разных словах значит разное.', kind: 'traps', traps: SYL_TRAPS },
  { id: 'more', h: 'Ещё полезные слоги', sub: '', kind: 'rows', rows: SYL_MORE.map(r => ({ s: r.s, m: r.m, w: r.w })) },
  { id: 'traps2', h: 'Ещё ловушки', sub: '', kind: 'traps', traps: SYL_TRAPS_MORE },
  { id: 'skip', h: 'Сложные или пока не нужные: просто знать', sub: 'У этих слогов слишком много значений или их нет. Запоминай слова целиком.', kind: 'skip', rows: SYL_SKIP.map(r => ({ s: r.s, m: r.note, w: r.w })) },
] as const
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

    <section v-for="sec in SECTIONS" :key="sec.id" class="rsyl-sec">
      <h2 class="rsyl-h">{{ sec.h }}</h2>
      <p v-if="sec.sub" class="rsyl-sub">{{ sec.sub }}</p>
      <table v-if="sec.kind === 'traps'" class="rsyl-table">
        <thead><tr><th class="rsyl-th-s">Слог</th><th>Значения и слова</th></tr></thead>
        <tbody>
          <tr v-for="t in sec.traps" :key="t.s">
            <td class="rsyl-s">{{ t.s }}</td>
            <td>
              <div v-for="g in t.m" :key="g.m" class="rsyl-g">
                <span class="rsyl-gm">{{ g.m }}</span>
                <span class="rsyl-words"><SyllableWord v-for="w in g.w" :key="w" :entry="w" :hl="t.s" :print="print" /></span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <table v-else class="rsyl-table" :class="{ 'rsyl-skip': sec.kind === 'skip' }">
        <thead><tr><th class="rsyl-th-s">Слог</th><th class="rsyl-th-m">Значение</th><th>Твои слова</th></tr></thead>
        <tbody>
          <tr v-for="r in sec.rows" :key="r.s + r.m">
            <td class="rsyl-s">{{ r.s }}</td>
            <td class="rsyl-m">{{ r.m }}</td>
            <td><span class="rsyl-words"><SyllableWord v-for="w in r.w" :key="w" :entry="w" :hl="r.s" :print="print" /></span></td>
          </tr>
        </tbody>
      </table>
    </section>

    <p class="rsyl-end">
      Достаточно знать значение слога: тогда новые слова угадываются по знакомым частям.
      Слова, подчёркнутые пунктиром, пока не внесены в словарь сайта, они даны для примера; остальные взяты из твоего словаря.
    </p>
  </div>
</template>

<style>
.rsyl { --rsyl-ink: #2a2a45; --rsyl-muted: #6b6b88; --rsyl-pink: #d64da9; --rsyl-violet: #6c5bd6; --rsyl-line: #ece6fb; --rsyl-ko: 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif;
  color: var(--rsyl-ink); font-size: 17px; line-height: 1.5; word-break: keep-all; }
.rsyl-lead { margin: 0 0 6px; max-width: 760px; color: var(--rsyl-muted); }
.rsyl-lead b { font-family: var(--rsyl-ko); color: var(--rsyl-pink); }
.rsyl-lead .rsyl-mark { font-family: inherit; }
.rsyl-sec { margin-top: 38px; }
.rsyl-h { margin: 0 0 4px; font-family: inherit; font-size: 26px; font-weight: 700; color: var(--rsyl-ink); }
.rsyl-sub { margin: 0 0 12px; font-size: 15px; color: var(--rsyl-muted); }

/* таблица раздела */
.rsyl-table { width: 100%; margin-top: 12px; border-collapse: separate; border-spacing: 0; background: #fff; border: 1px solid var(--rsyl-line); border-radius: 18px; overflow: hidden; box-shadow: 0 14px 40px -24px rgba(80, 70, 160, .5); }
.rsyl-sub + .rsyl-table { margin-top: 0; }
.rsyl-table th { padding: 11px 18px; text-align: left; font-size: 13px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: #fff; background: linear-gradient(100deg, #e86bc0, #8f7cf0); }
.rsyl-table td { padding: 14px 18px; vertical-align: top; border-top: 1px solid #f0ecfa; }
.rsyl-table tbody tr:nth-child(even) { background: #fcfaff; }
.rsyl-th-s, .rsyl-s { width: 112px; }
.rsyl-th-m, .rsyl-m { width: 210px; }
.rsyl-s { font-family: var(--rsyl-ko); font-size: 38px; font-weight: 700; line-height: 1.2; color: var(--rsyl-violet); white-space: nowrap; }
.rsyl-m { font-size: 17px; font-weight: 600; }
.rsyl-skip .rsyl-m { font-size: 15px; font-weight: 500; color: var(--rsyl-muted); }
.rsyl-skip .rsyl-s { color: #9c9abf; }
.rsyl-words { display: flex; flex-wrap: wrap; gap: 8px 20px; }
.rsyl-g { display: flex; gap: 6px 14px; margin-bottom: 8px; }
.rsyl-g:last-child { margin-bottom: 0; }
.rsyl-gm { flex: 0 0 180px; padding-top: 2px; font-size: 15.5px; font-weight: 700; color: #c4572f; }
.rsyl-g .rsyl-words { flex: 1; }

/* слово: корейский сверху, перевод и пометка под ним */
.rsyl-w { display: inline-flex; flex-direction: column; gap: 0; padding: 0; font: inherit; color: inherit; text-align: left; background: none; border: 0; }
.rsyl-w.btn { cursor: pointer; transition: transform .15s; }
.rsyl-w.btn:hover, .rsyl-w.btn:focus-visible { transform: translateY(-1px); outline: none; }
.rsyl-w.btn:hover .rsyl-ko, .rsyl-w.btn:focus-visible .rsyl-ko { color: var(--rsyl-violet); }
.rsyl-w.ext .rsyl-ko { border-bottom: 1.5px dashed #c9c2e8; }
.rsyl-ko { font-family: var(--rsyl-ko); font-size: 22px; font-weight: 700; line-height: 1.3; }
.rsyl-ko b { color: var(--rsyl-pink); }
.rsyl-ru { font-size: 14px; line-height: 1.25; color: var(--rsyl-muted); }
.rsyl-note { font-size: 14px; line-height: 1.25; font-weight: 600; color: var(--rsyl-violet); }

/* сборка слова: часть + часть = слово */
.rsyl-build { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
.rsyl-eq { display: flex; flex-wrap: nowrap; align-items: center; gap: 8px; max-width: 100%; overflow-x: auto; white-space: nowrap; padding: 10px 16px; background: #fff; border: 1px solid var(--rsyl-line); border-radius: 14px; }
.rsyl-eq > * { flex: none; }
.rsyl-part { display: inline-flex; flex-direction: column; align-items: center; padding: 2px 10px; border-radius: 10px; background: #f1edff; }
.rsyl-pk { font-family: var(--rsyl-ko); font-size: 23px; font-weight: 700; color: var(--rsyl-violet); }
.rsyl-part small { font-size: 13px; line-height: 1.2; color: var(--rsyl-muted); }
.rsyl-op { font-weight: 700; color: var(--rsyl-muted); }
.rsyl-res { display: inline-flex; padding: 2px 10px; border: 1.5px solid #e86bc0; border-radius: 10px; }
.rsyl-res .rsyl-ko { font-size: 21px; }
.rsyl-end { margin: 28px 0 0; padding: 12px 16px; border-radius: 14px; background: rgba(143, 124, 240, .1); font-size: 15px; color: var(--rsyl-muted); }

@media screen and (max-width: 760px) {
  .rsyl-table, .rsyl-table tbody { display: block; }
  .rsyl-table thead { display: none; }
  .rsyl-table tbody tr { display: grid; grid-template-columns: 84px 1fr; border-top: 1px solid #f0ecfa; }
  .rsyl-table tbody tr:first-child { border-top: 0; }
  .rsyl-table td { border-top: 0; padding: 10px 14px; }
  .rsyl-table td:last-child:not(.rsyl-m) { grid-column: 1 / -1; padding-top: 0; }
  .rsyl-s { width: auto; font-size: 32px; }
  .rsyl-m { width: auto; }
  .rsyl-g { flex-direction: column; }
  .rsyl-gm { flex-basis: auto; }
  .rsyl-eq { flex: 1 1 100%; gap: 5px; padding: 8px 10px; }
  .rsyl-pk { font-size: 17px; }
  .rsyl-part { padding: 2px 7px; }
  .rsyl-part small, .rsyl-eq .rsyl-ru { font-size: 11px; }
  .rsyl-res .rsyl-ko { font-size: 16px; }
  .rsyl-res { padding: 2px 7px; }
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
  .rsyl-print .rsyl-lead { font-size: 9.5pt; }
  .rsyl-print .rsyl-sec { margin-top: 14px; }
  .rsyl-print .rsyl-h { font-size: 13pt; break-after: avoid; }
  .rsyl-print .rsyl-sub { margin-bottom: 6px; font-size: 9pt; break-after: avoid; }
  .rsyl-print .rsyl-table { margin-top: 6px; box-shadow: none; border-radius: 10px; border-color: #ddd9ee; }
  .rsyl-print .rsyl-sub + .rsyl-table { margin-top: 0; }
  .rsyl-print .rsyl-table tr { break-inside: avoid; }
  .rsyl-print .rsyl-table th { padding: 4px 9px; font-size: 7.5pt; }
  .rsyl-print .rsyl-table td { padding: 4px 9px; }
  .rsyl-print .rsyl-th-s, .rsyl-print .rsyl-s { width: 52px; }
  .rsyl-print .rsyl-th-m, .rsyl-print .rsyl-m { width: 120px; }
  .rsyl-print .rsyl-s { font-size: 18pt; }
  .rsyl-print .rsyl-m { font-size: 9.5pt; }
  .rsyl-print .rsyl-skip .rsyl-m { font-size: 8.5pt; }
  .rsyl-print .rsyl-words { gap: 2px 10px; }
  .rsyl-print .rsyl-g { gap: 2px 8px; margin-bottom: 3px; }
  .rsyl-print .rsyl-gm { flex-basis: 100px; font-size: 9pt; }
  .rsyl-print .rsyl-ko { font-size: 11.5pt; }
  .rsyl-print .rsyl-ru, .rsyl-print .rsyl-note { font-size: 7.5pt; }
  .rsyl-print .rsyl-build { gap: 5px; margin-top: 7px; }
  .rsyl-print .rsyl-eq { overflow: visible; gap: 5px; padding: 5px 8px; border-color: #ddd9ee; border-radius: 10px; break-inside: avoid; }
  .rsyl-print .rsyl-pk { font-size: 12pt; }
  .rsyl-print .rsyl-part { padding: 1px 7px; border-radius: 8px; }
  .rsyl-print .rsyl-part small { font-size: 7.5pt; }
  .rsyl-print .rsyl-op { font-size: 11pt; }
  .rsyl-print .rsyl-end { margin-top: 12px; padding: 7px 10px; font-size: 8.5pt; }
}
</style>
