<script setup lang="ts">
// График уроков с Лерой по всем книгам 1A–4B: сверху плашки и вкладки книг, ниже выбранная книга лесенкой (снизу старт, вверх уроки). Данные и порядок: data/korean/lessonPlan.ts
import { computed } from 'vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { G } from '@/data/korean/grammar'
import { BOOKS, buildPlan, fmtShort, PLAN_START, type BookId } from '@/data/korean/lessonPlan'

const plan = computed(() => buildPlan(G))
/** книга в адресе (`?book=2A`); по умолчанию 1B, ближайшая после пройденной 1A */
const book = useQueryParam<BookId>('book', '1B', BOOKS.map(b => b.id))
const year = (d: string) => d.slice(0, 4)
const fmtFull = (d: string) => (d ? `${fmtShort(d)}.${year(d)}` : '')
const fmtMonth = (d: string) => (d ? `${d.slice(5, 7)}.${year(d)}` : '')
const lessonWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'урок' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'урока' : 'уроков')

const books = computed(() =>
  plan.value.books.map(b => ({
    ...b,
    first: b.lessons[0]?.date ?? '',
    last: b.lessons.at(-1)?.date ?? '',
    done: b.lessons.filter(l => !l.planned).length,
    /** уроки и субботы без урока одним списком по датам (пропуски только у 1A: отмены уже были) */
    rows: [
      ...b.lessons.map(l => ({ ...l, gap: false as const })),
      ...(b.book === '1A' ? plan.value.gaps.map(g => ({ gap: true as const, date: g.date, no: 0, reason: g.reason })) : []),
    ].sort((x, y) => x.date.localeCompare(y.date)),
  })),
)
const cur = computed(() => books.value.find(b => b.book === book.value) ?? books.value[0]!)
const total = computed(() => books.value.reduce((n, b) => n + b.lessons.length, 0))
const end = computed(() => books.value.at(-1)?.last ?? '')
const nextKey = computed(() => {
  for (const b of plan.value.books) {
    const l = b.lessons.find(x => x.planned)
    if (l) return `${b.book}-${l.no}`
  }
  return ''
})
</script>

<template>
  <div class="bp-wrap">
    <div class="bp-top">
      <span class="bp-pill"><i>Старт</i><b>{{ fmtFull(PLAN_START) }}</b></span>
      <span class="bp-pill"><i>Конец книги 1A</i><b>{{ fmtFull(books[0]?.last ?? '') }}</b></span>
      <span v-if="plan.gaps.length" class="bp-pill skip"><i>Урока не было</i><b>{{ plan.gaps.map(g => fmtShort(g.date)).join(', ') }}</b></span>
      <span class="bp-pill est"><i>Конец книги 4B (по плану)</i><b>{{ fmtFull(end) }}</b></span>
      <span class="bp-pill"><i>Всего уроков до конца</i><b>{{ total }}</b></span>
      <span v-if="plan.startGapWeeks > 0" class="bp-pill warn">
        <i>Не сходится</i><b>{{ plan.startGapWeeks }} {{ plan.startGapWeeks === 1 ? 'суббота' : 'субботы' }} без урока: первый урок выходит на {{ fmtShort(books[0]?.first ?? '') }}</b>
      </span>
    </div>

    <div class="bp-road" role="tablist" aria-label="Книги">
      <button
        v-for="b in books"
        :key="b.book"
        type="button"
        role="tab"
        class="bp-book"
        :class="{ on: cur.book === b.book, est: b.est, done: b.done === b.lessons.length }"
        :aria-selected="cur.book === b.book"
        @click="book = b.book"
      >
        <b>{{ b.book }}</b>
        <small>{{ fmtMonth(b.first) }} — {{ fmtMonth(b.last) }}</small>
        <span class="bp-bar" aria-hidden="true"><i :style="{ width: (b.done / b.lessons.length) * 100 + '%' }"></i></span>
        <small>{{ b.done }} из {{ b.lessons.length }}{{ b.est ? ' · по аналогии' : '' }}</small>
      </button>
    </div>

    <p v-if="cur.est" class="bp-est">
      Оглавления книги {{ cur.book }} я не нашёл: число единиц и порядок уроков взяты по аналогии с книгами 1A, 1B и 2A (по 9 единиц, на каждую два урока по двум грамматикам и закрепление). Даты идут по субботе на урок без каникул.
    </p>
    <p v-else-if="cur.book === '2A'" class="bp-est">
      Названия уроков с сайта издательства. Грамматику по урокам там не пишут: она в книжке «문법 설명» внутри учебника. Даты идут по субботе на урок без каникул.
    </p>

    <h4 class="bp-h">
      Книга {{ cur.book }}
      <small>{{ cur.lessons.length }} {{ lessonWord(cur.lessons.length) }} · {{ fmtFull(cur.first) }} — {{ fmtFull(cur.last) }}{{ cur.done === 0 ? ' · по плану' : '' }}</small>
    </h4>
    <ol class="bp-list">
      <li
        v-for="l in cur.rows"
        :key="l.gap ? `g${l.date}` : l.no"
        class="bp-row"
        :class="l.gap ? ['skip'] : [l.kind, { todo: l.planned, est: l.est, next: nextKey === `${cur.book}-${l.no}` }]"
      >
        <template v-if="l.gap">
          <span class="bp-dot" aria-hidden="true"></span>
          <span class="bp-date">{{ fmtShort(l.date) }}</span>
          <span class="bp-body"><b class="bp-sec">Урока не было</b><em class="bp-note">отмена, урок не состоялся</em></span>
        </template>
        <template v-else>
          <span class="bp-dot" aria-hidden="true">{{ l.kind === 'review' ? '✳︎' : '' }}</span>
          <span class="bp-date">{{ fmtShort(l.date) }}<small>{{ l.date.slice(2, 4) }}</small></span>
          <span class="bp-body">
            <template v-if="l.kind === 'pair'">
              <b class="bp-sec">{{ l.section }}</b>
              <span v-if="l.title" class="bp-chip title" :title="l.title">{{ l.title }}</span>
              <span v-for="c in l.cards" :key="c.id" class="bp-chip" :title="c.ko"><i>{{ c.item }}</i> {{ c.ko }}</span>
              <span v-if="!l.title && !l.cards.length" class="bp-chip ghost">две грамматики урока</span>
              <em v-if="l.note" class="bp-note">{{ l.note }}</em>
            </template>
            <template v-else>
              <b class="bp-sec">Закрепление</b>
              <span class="bp-chip rev">единица {{ l.unit }}</span>
            </template>
          </span>
        </template>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.bp-wrap { text-align: left; }
.bp-top { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.bp-pill { display: inline-flex; flex-direction: column; gap: 1px; padding: 8px 14px; border-radius: 14px; background: linear-gradient(100deg, rgba(255, 224, 240, .8), rgba(222, 236, 255, .8)); border: 1px solid rgba(214, 77, 169, .2); }
.bp-pill i { font-style: normal; font-size: 11.5px; color: var(--muted); }
.bp-pill b { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.bp-pill.skip, .bp-pill.est { background: rgba(255, 255, 255, .75); border-style: dashed; }
.bp-pill.warn { background: rgba(255, 233, 226, .9); border-color: rgba(180, 69, 47, .35); }
.bp-pill.warn b { color: #b4452f; font-size: 13px; }
.bp-road { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
@media (max-width: 900px) { .bp-road { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
.bp-book { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: inherit; font: inherit; text-align: left; cursor: pointer; }
.bp-book b { font-size: 16px; }
.bp-book small { color: var(--muted); font-size: 11.5px; line-height: 1.3; }
.bp-book.est { border-style: dashed; }
.bp-book.on { border-color: var(--gold); background: var(--gold-soft); }
.bp-book.done b::after { content: ' ✓'; color: var(--pink, #d64da9); }
.bp-bar { height: 5px; border-radius: 99px; background: rgba(143, 180, 255, .3); overflow: hidden; }
.bp-bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--pink, #d64da9), #8fb4ff); }
.bp-est { margin: 14px 0 0; padding: 10px 14px; border-radius: 12px; background: rgba(222, 236, 255, .7); font-size: 13px; line-height: 1.5; color: var(--muted); }
.bp-h { margin: 18px 0 8px; font-size: 15px; font-weight: 700; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.bp-h small { color: var(--muted); font-size: 12.5px; font-weight: 500; }
.bp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column-reverse; position: relative; max-width: 820px; }
.bp-list::before { content: ''; position: absolute; left: 8px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: linear-gradient(0deg, var(--pink, #d64da9), #8fb4ff); opacity: .45; }
.bp-row { position: relative; display: grid; grid-template-columns: 18px 52px minmax(0, 1fr); gap: 8px; align-items: start; padding: 4px 0; font-size: 13.5px; }
.bp-dot { position: relative; z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 1px; border-radius: 50%; background: var(--pink, #d64da9); color: #fff; font-size: 11px; line-height: 1; border: 2px solid #fff; box-sizing: border-box; }
.bp-row.review .bp-dot { background: #5b7fe0; }
.bp-row.todo .bp-dot { background: #fff; border-color: #8fb4ff; color: #5b7fe0; }
.bp-row.est .bp-dot { border-style: dashed; }
.bp-row.next .bp-dot { box-shadow: 0 0 0 4px rgba(143, 180, 255, .45); }
.bp-row.skip .bp-dot { background: #fff; border-color: #d8a8a0; }
.bp-row.skip .bp-sec { color: var(--muted); font-weight: 600; }
.bp-date { color: var(--muted); font-variant-numeric: tabular-nums; font-weight: 600; padding-top: 1px; white-space: nowrap; }
.bp-date small { margin-left: 3px; font-size: 10.5px; font-weight: 500; opacity: .7; }
.bp-body { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-width: 0; }
.bp-sec { font-weight: 700; margin-right: 2px; }
.bp-chip { max-width: 100%; padding: 2px 9px; border-radius: 99px; background: rgba(255, 255, 255, .8); border: 1px solid rgba(214, 77, 169, .22); font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bp-chip i { font-style: normal; color: var(--pink, #d64da9); font-weight: 700; }
.bp-chip.rev { border-color: rgba(91, 127, 224, .35); color: #3d5bb8; background: rgba(222, 236, 255, .9); }
.bp-chip.title { border-color: rgba(91, 127, 224, .3); }
.bp-chip.ghost { color: var(--muted); border-style: dashed; background: transparent; }
.bp-row.todo .bp-chip { border-style: dashed; opacity: .9; }
.bp-note { font-style: normal; color: var(--muted); font-size: 12px; }
</style>
