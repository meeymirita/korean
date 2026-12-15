<script setup lang="ts">
// График уроков с Лерой по книгам 1A и 1B: снизу старт, вверх уроки по субботам, закрепление после каждой единицы (данные и порядок: data/korean/lessonPlan.ts)
import { computed } from 'vue'
import { G } from '@/data/korean/grammar'
import { buildPlan, fmtShort, PLAN_START } from '@/data/korean/lessonPlan'

const plan = computed(() => buildPlan(G))
/** строки снизу вверх: у списка `column-reverse`, поэтому порядок в данных прямой */
const books = computed(() =>
  plan.value.books.map(b => ({
    ...b,
    /** уроки и субботы без урока одним списком по датам (пропуски только у 1A: отмены уже были) */
    rows: [
      ...b.lessons.map(l => ({ ...l, gap: false as const })),
      ...(b.book === '1A' ? plan.value.gaps.map(g => ({ gap: true as const, date: g.date, no: 0, reason: g.reason })) : []),
    ].sort((x, y) => x.date.localeCompare(y.date)),
    first: b.lessons[0]?.date ?? '',
    last: b.lessons.at(-1)?.date ?? '',
    done: b.lessons.filter(l => !l.planned).length,
  })),
)
const nextNo = computed(() => {
  for (const b of plan.value.books) {
    const l = b.lessons.find(x => x.planned)
    if (l) return `${b.book}-${l.no}`
  }
  return ''
})
const year = (d: string) => d.slice(0, 4)
const fmtFull = (d: string) => (d ? `${fmtShort(d)}.${year(d)}` : '')
const lessonWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'урок' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'урока' : 'уроков')
</script>

<template>
  <div class="bp-wrap">
    <div class="bp-top">
      <span class="bp-pill"><i>Старт</i><b>{{ fmtFull(PLAN_START) }}</b></span>
      <span class="bp-pill"><i>Проведено уроков</i><b>{{ books[0]?.lessons.length }}</b></span>
      <span class="bp-pill"><i>Конец книги 1A</i><b>{{ fmtFull(books[0]?.last ?? '') }}</b></span>
      <span v-if="plan.gaps.length" class="bp-pill skip"><i>Урока не было</i><b>{{ plan.gaps.map(g => fmtShort(g.date)).join(', ') }}</b></span>
      <span v-if="plan.startGapWeeks > 0" class="bp-pill warn">
        <i>Не сходится</i><b>{{ plan.startGapWeeks }} {{ plan.startGapWeeks === 1 ? 'суббота' : 'субботы' }} без урока: первый урок выходит на {{ fmtShort(books[0]?.first ?? '') }}</b>
      </span>
    </div>
  <div class="bp">
    <div v-for="b in books" :key="b.book" class="bp-col" :class="{ plan: b.done === 0 }">
      <h4 class="bp-h">
        Книга {{ b.book }}
        <small>{{ b.lessons.length }} {{ lessonWord(b.lessons.length) }} · {{ fmtShort(b.first) }}.{{ year(b.first) }} — {{ fmtShort(b.last) }}.{{ year(b.last) }}{{ b.done === 0 ? ' · по плану' : '' }}</small>
      </h4>
      <ol class="bp-list">
        <li v-for="l in b.rows" :key="l.gap ? `g${l.date}` : l.no" class="bp-row" :class="l.gap ? ['skip'] : [l.kind, { todo: l.planned, next: nextNo === `${b.book}-${l.no}` }]">
          <template v-if="l.gap">
            <span class="bp-dot" aria-hidden="true"></span>
            <span class="bp-date">{{ fmtShort(l.date) }}</span>
            <span class="bp-body"><b class="bp-sec">Урока не было</b><em class="bp-note">отмена, урок не состоялся</em></span>
          </template>
          <template v-else>
          <span class="bp-dot" aria-hidden="true">{{ l.kind === 'review' ? '✳︎' : '' }}</span>
          <span class="bp-date">{{ fmtShort(l.date) }}</span>
          <span class="bp-body">
            <template v-if="l.kind === 'pair'">
              <b class="bp-sec">{{ l.section }}</b>
              <span v-for="c in l.cards" :key="c.id" class="bp-chip" :title="c.ko"><i>{{ c.item }}</i> {{ c.ko }}</span>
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
  </div>
  </div>
</template>

<style scoped>
.bp-top { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.bp-pill { display: inline-flex; flex-direction: column; gap: 1px; padding: 8px 14px; border-radius: 14px; background: linear-gradient(100deg, rgba(255, 224, 240, .8), rgba(222, 236, 255, .8)); border: 1px solid rgba(214, 77, 169, .2); }
.bp-pill i { font-style: normal; font-size: 11.5px; color: var(--muted); }
.bp-pill b { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.bp-pill.skip { background: rgba(255, 255, 255, .75); border-style: dashed; }
.bp-pill.warn { background: rgba(255, 233, 226, .9); border-color: rgba(180, 69, 47, .35); }
.bp-pill.warn b { color: #b4452f; font-size: 13px; }
.bp { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px; margin-top: 14px; padding-top: 14px; border-top: 1px solid rgba(214, 77, 169, .2); text-align: left; }
@media (max-width: 760px) { .bp { grid-template-columns: minmax(0, 1fr); } }
.bp-h { margin: 0 0 8px; font-size: 15px; font-weight: 700; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.bp-h small { color: var(--muted); font-size: 12.5px; font-weight: 500; }
.bp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column-reverse; position: relative; }
.bp-list::before { content: ''; position: absolute; left: 8px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: linear-gradient(0deg, var(--pink, #d64da9), #8fb4ff); opacity: .45; }
.bp-col.plan .bp-list::before { background: repeating-linear-gradient(0deg, #8fb4ff 0 6px, transparent 6px 11px); opacity: .7; }
.bp-row { position: relative; display: grid; grid-template-columns: 18px 44px minmax(0, 1fr); gap: 8px; align-items: start; padding: 4px 0; font-size: 13.5px; }
.bp-dot { position: relative; z-index: 1; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 1px; border-radius: 50%; background: var(--pink, #d64da9); color: #fff; font-size: 11px; line-height: 1; border: 2px solid #fff; box-sizing: border-box; }
.bp-row.review .bp-dot { background: #5b7fe0; }
.bp-row.todo .bp-dot { background: #fff; border-color: #8fb4ff; color: #5b7fe0; }
.bp-row.next .bp-dot { box-shadow: 0 0 0 4px rgba(143, 180, 255, .45); }
.bp-row.skip .bp-dot { background: #fff; border-color: #d8a8a0; }
.bp-row.skip .bp-sec { color: var(--muted); font-weight: 600; }
.bp-date { color: var(--muted); font-variant-numeric: tabular-nums; font-weight: 600; padding-top: 1px; }
.bp-body { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-width: 0; }
.bp-sec { font-weight: 700; margin-right: 2px; }
.bp-chip { max-width: 100%; padding: 2px 9px; border-radius: 99px; background: rgba(255, 255, 255, .8); border: 1px solid rgba(214, 77, 169, .22); font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bp-chip i { font-style: normal; color: var(--pink, #d64da9); font-weight: 700; }
.bp-chip.rev { border-color: rgba(91, 127, 224, .35); color: #3d5bb8; background: rgba(222, 236, 255, .9); }
.bp-row.todo .bp-chip { border-style: dashed; opacity: .85; }
.bp-note { font-style: normal; color: var(--muted); font-size: 12px; }
</style>
