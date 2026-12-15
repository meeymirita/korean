<script setup lang="ts">
// График уроков с Лерой по всем книгам 1A–4B: сверху плашки и вкладки книг, ниже выбранная книга лесенкой (снизу старт, вверх уроки). Данные и порядок: data/korean/lessonPlan.ts
import { computed } from 'vue'
import BookNotes from '@/components/korean/BookNotes.vue'
import Icon from '@/components/Icon.vue'
import { usePersisted } from '@/composables/usePersisted'
import { useQueryParam } from '@/composables/useQueryParam'
import { G } from '@/data/korean/grammar'
import { BOOKS, buildPlan, fmtShort, PLAN_START, type BookId } from '@/data/korean/lessonPlan'

const plan = computed(() => buildPlan(G))
/** книга в адресе (`?book=2A`); по умолчанию 1B, ближайшая после пройденной 1A */
const book = useQueryParam<BookId>('book', '1B', BOOKS.map(b => b.id))
/** книги, которые по умолчанию скрыты (данных по ним пока мало, «по аналогии»); кнопка в ряду вкладок показывает их */
const LATER: BookId[] = ['2B', '3A', '3B', '4A', '4B']
const showLater = usePersisted('book-plan-later', false, v => typeof v === 'boolean')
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
/** открытая по адресу скрытая книга сама раскрывает ряд, чтобы вкладка была видна */
const laterOpen = computed(() => showLater.value || LATER.includes(book.value))
const shown = computed(() => books.value.filter(b => laterOpen.value || !LATER.includes(b.book)))
const cur = computed(() => books.value.find(b => b.book === book.value) ?? books.value[0]!)
const total = computed(() => books.value.reduce((n, b) => n + b.lessons.length, 0))
const end = computed(() => books.value.at(-1)?.last ?? '')
const doneAll = computed(() => books.value.reduce((n, b) => n + b.done, 0))
const pctAll = computed(() => (total.value ? Math.round((doneAll.value / total.value) * 100) : 0))
const pctCur = computed(() => Math.round((cur.value.done / (cur.value.lessons.length || 1)) * 100))
/** уроки выбранной книги по месяцам: для столбиков справа */
const months = computed(() => {
  const by = new Map<string, { n: number; done: number }>()
  for (const l of cur.value.lessons) {
    const k = l.date.slice(0, 7)
    const m = by.get(k) ?? { n: 0, done: 0 }
    m.n++
    if (!l.planned) m.done++
    by.set(k, m)
  }
  return [...by].map(([k, m]) => ({ key: k, label: k.slice(5, 7), year: k.slice(0, 4), ...m }))
})
const maxMonth = computed(() => Math.max(1, ...months.value.map(m => m.n)))
/** ближайший урок впереди и сколько суббот до конца выбранной книги */
const upcoming = computed(() => cur.value.lessons.find(l => l.planned) ?? null)
const leftInBook = computed(() => cur.value.lessons.filter(l => l.planned).length)
/** единицы выбранной книги: номер, название (если есть) и пройдено ли закрепление */
const units = computed(() => cur.value.lessons.filter(l => l.kind === 'review').map(l => ({ unit: l.unit, title: l.title ?? '', done: !l.planned })))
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
    <div class="bp-head">
      <p class="bp-intro">
        Уроки по субботам: на каждом две грамматики из книги, а после двух уроков единицы ещё один, «закрепление» всей единицы. Книги 1A и 1B из ваших карточек, 2A–4B по оглавлениям издательства (названия уроков). Снизу старт, вверх идут уроки. Розовая точка это урок по двум грамматикам, синяя звезда закрепление, пунктир это план вперёд.
      </p>
      <div class="bp-card bp-ring-card bp-ring-all">
        <div class="bp-ring" :style="{ '--p': pctAll + '%' }" role="img" :aria-label="`Пройдено ${doneAll} из ${total} уроков`"><b>{{ pctAll }}%</b></div>
        <div>
          <b>Весь путь до 4B</b>
          <span class="bp-big">{{ doneAll }} <i>из {{ total }}</i></span>
          <small>осталось {{ total - doneAll }} {{ lessonWord(total - doneAll) }}, до {{ fmtFull(end) }}</small>
        </div>
      </div>
    </div>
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

    <div class="bp-road" role="tablist" aria-label="Книги" :style="{ '--cols': shown.length + 1 }">
      <button
        v-for="b in shown"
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
      <button type="button" class="bp-more" :aria-expanded="laterOpen" @click="laterOpen ? (showLater = false, LATER.includes(book) && (book = '1B')) : (showLater = true)">
        {{ laterOpen ? 'Скрыть 2B–4B' : 'Показать 2B–4B' }}
      </button>
    </div>

    <p v-if="cur.est" class="bp-todo"><b>Актуализировать по мере поступления.</b> Сейчас здесь предварительные данные: когда Лера даст темы, заменим названия уроков настоящими грамматиками и уточним даты.</p>
    <p v-if="cur.est" class="bp-est">
      Единицы и названия уроков книги {{ cur.book }} с сайта издательства. Грамматику по урокам там не пишут (она в книжке «문법 설명» внутри учебника), поэтому две грамматики на урок и закрепление после единицы я принял по аналогии с 1A и 1B. Даты идут по субботе на урок без каникул.
    </p>

    <div class="bp-grid">
    <div class="bp-main">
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
              <span class="bp-chip rev">единица {{ l.unit }}{{ l.title ? ` · ${l.title}` : '' }}</span>
            </template>
          </span>
        </template>
      </li>
    </ol>
    <BookNotes :book="cur.book" />
    </div>

    <aside class="bp-aside" aria-label="Сводка по книге">
      <div class="bp-card bp-ring-card">
        <div class="bp-ring own" :style="{ '--p': pctCur + '%' }" role="img" :aria-label="`Книга ${cur.book}: пройдено ${cur.done} из ${cur.lessons.length}`"><b>{{ pctCur }}%</b></div>
        <div>
          <b>Книга {{ cur.book }}</b>
          <span class="bp-big">{{ cur.done }} <i>из {{ cur.lessons.length }}</i></span>
          <small>осталось {{ leftInBook }} {{ lessonWord(leftInBook) }}, до {{ fmtFull(cur.last) }}</small>
        </div>
      </div>
      <div v-if="upcoming" class="bp-card bp-next-card">
        <small>Ближайший урок книги {{ cur.book }}</small>
        <span class="bp-next">{{ fmtFull(upcoming.date) }}</span>
        <b>{{ upcoming.kind === 'review' ? `Закрепление, единица ${upcoming.unit}` : upcoming.section }}</b>
        <span v-if="upcoming.title && upcoming.kind === 'pair'" class="bp-chip title">{{ upcoming.title }}</span>
        <span v-for="c in upcoming.cards" :key="c.id" class="bp-chip"><i>{{ c.item }}</i> {{ c.ko }}</span>
      </div>
      <div class="bp-card">
        <b>Путь по книгам</b>
        <button v-for="b in shown" :key="b.book" type="button" class="bp-route" :class="{ on: b.book === cur.book, est: b.est }" @click="book = b.book">
          <span class="bp-route-id">{{ b.book }}</span>
          <span class="bp-route-bar"><span :style="{ width: Math.round((b.done / (b.lessons.length || 1)) * 100) + '%' }"></span></span>
          <small>{{ b.done }}/{{ b.lessons.length }}</small>
        </button>
      </div>
      <div class="bp-card">
        <b>Книга {{ cur.book }} по месяцам</b>
        <div class="bp-bars" role="img" :aria-label="`Уроков в месяц: ${months.map(m => m.label + '.' + m.year + ' ' + m.n).join(', ')}`">
          <div v-for="m in months" :key="m.key" class="bp-bar-col" :title="`${m.label}.${m.year}: ${m.n} ${lessonWord(m.n)}`">
            <span class="bp-col-n">{{ m.n }}</span>
            <span class="bp-col" :class="{ done: m.done === m.n }" :style="{ height: Math.max(8, (m.n / maxMonth) * 64) + 'px' }"></span>
            <small>{{ m.label }}</small>
          </div>
        </div>
        <small class="bp-sub">{{ pctCur }}% книги пройдено, осталось {{ leftInBook }} {{ lessonWord(leftInBook) }}</small>
      </div>
      <div class="bp-card">
        <b>Единицы книги</b>
        <div class="bp-units">
          <span v-for="u in units" :key="u.unit" class="bp-unit" :class="{ done: u.done }" :title="u.title"><i>{{ u.unit }}</i>{{ u.title || `единица ${u.unit}` }}</span>
        </div>
      </div>
      <div class="bp-card bp-deco" aria-hidden="true">
        <Icon name="sakura" class="bp-sakura" />
        <span class="bp-deco-ko">천천히, 꾸준히</span>
        <small>{{ cur.done === cur.lessons.length ? 'Книга пройдена' : 'Шаг за шагом' }}</small>
      </div>
    </aside>
    </div>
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
.bp-road { display: grid; grid-template-columns: repeat(var(--cols, 8), minmax(0, 1fr)); gap: 8px; margin-top: 16px; }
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
.bp-todo { margin: 14px 0 0; padding: 9px 14px; border-radius: 12px; background: rgba(255, 244, 214, .85); border: 1px dashed rgba(200, 150, 40, .5); font-size: 13px; line-height: 1.45; }
.bp-grid { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 28px; align-items: start; }
@media (max-width: 1000px) { .bp-grid { grid-template-columns: minmax(0, 1fr); } }
.bp-main { min-width: 0; }
.bp-aside { display: flex; flex-direction: column; gap: 14px; margin-top: 18px; }
@media (max-width: 1000px) { .bp-aside { position: static; } }
.bp-card { display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; border-radius: 18px; border: 1px solid rgba(214, 77, 169, .2); background: linear-gradient(100deg, rgba(255, 236, 247, .8), rgba(226, 238, 255, .8)); }
.bp-card b { font-size: 14px; }
.bp-card small { color: var(--muted); font-size: 12.5px; }
.bp-head { display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: 28px; align-items: center; margin-top: 14px; }
@media (max-width: 1000px) { .bp-head { grid-template-columns: minmax(0, 1fr); gap: 12px; } }
.bp-intro { margin: 0; max-width: 70ch; font-size: 14.5px; line-height: 1.55; color: var(--muted); }
.bp-ring-all .bp-ring { background: conic-gradient(#5b7fe0 var(--p), rgba(214, 77, 169, .22) 0); }
.bp-ring.own { background: conic-gradient(var(--pink, #d64da9) var(--p), rgba(143, 180, 255, .35) 0); }
.bp-ring-card { flex-direction: row; align-items: center; gap: 14px; }
.bp-ring-card > div:last-child { display: flex; flex-direction: column; gap: 2px; }
.bp-ring { flex: none; display: grid; place-items: center; width: 74px; height: 74px; border-radius: 50%; background: conic-gradient(var(--pink, #d64da9) var(--p), rgba(143, 180, 255, .35) 0); position: relative; }
.bp-ring::before { content: ''; position: absolute; inset: 9px; border-radius: 50%; background: rgba(255, 255, 255, .92); }
.bp-ring b { position: relative; font-size: 16px; font-variant-numeric: tabular-nums; }
.bp-more { flex: none; align-self: stretch; padding: 0 14px; border: 1px dashed rgba(91, 127, 224, .5); border-radius: 14px; background: rgba(255, 255, 255, .5); color: #3d5bb8; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.bp-more:hover { background: rgba(226, 238, 255, .9); }
.bp-big { font-size: 24px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1.1; }
.bp-big i { font-style: normal; font-size: 14px; font-weight: 600; color: var(--muted); }
.bp-next-card { gap: 8px; }
.bp-next-card .bp-chip { align-self: flex-start; }
.bp-route { display: grid; grid-template-columns: 28px minmax(0, 1fr) 44px; gap: 10px; align-items: center; padding: 4px 6px; border: 0; border-radius: 10px; background: transparent; color: inherit; font: inherit; cursor: pointer; text-align: left; }
.bp-route:hover, .bp-route.on { background: rgba(255, 255, 255, .7); }
.bp-route-id { font-weight: 700; font-size: 13px; }
.bp-route-bar { height: 8px; border-radius: 99px; background: rgba(143, 180, 255, .3); overflow: hidden; }
.bp-route-bar span { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--pink, #d64da9), #8fb4ff); }
.bp-route.est .bp-route-bar { background: repeating-linear-gradient(135deg, rgba(143, 180, 255, .35) 0 5px, rgba(143, 180, 255, .2) 5px 10px); }
.bp-route small { text-align: right; font-variant-numeric: tabular-nums; }
.bp-units { display: flex; flex-wrap: wrap; gap: 6px; }
.bp-unit { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; padding: 3px 10px 3px 4px; border-radius: 99px; background: rgba(255, 255, 255, .8); border: 1px dashed rgba(91, 127, 224, .4); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.bp-unit i { display: grid; place-items: center; flex: none; min-width: 20px; height: 20px; border-radius: 50%; background: rgba(143, 180, 255, .35); font-style: normal; font-weight: 700; font-size: 11px; }
.bp-unit.done { border-style: solid; border-color: rgba(214, 77, 169, .4); }
.bp-unit.done i { background: var(--pink, #d64da9); color: #fff; }
.bp-deco-ko { font-size: 22px; font-weight: 700; color: #b24a96; letter-spacing: .04em; }
.bp-bars { display: flex; align-items: flex-end; gap: 6px; min-height: 96px; padding-top: 4px; }
.bp-bar-col { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; }
.bp-col { width: 100%; max-width: 26px; border-radius: 6px 6px 3px 3px; background: repeating-linear-gradient(135deg, rgba(143, 180, 255, .75) 0 5px, rgba(143, 180, 255, .45) 5px 10px); }
.bp-col.done { background: linear-gradient(0deg, var(--pink, #d64da9), #8fb4ff); }
.bp-col-n { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.bp-bar-col small { font-size: 11px; }
.bp-sub { margin-top: 2px; }
.bp-next { font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
.bp-deco { align-items: center; padding: 18px; }
.bp-sakura { width: 84px; height: 84px; opacity: .9; }
.bp-h { margin: 18px 0 8px; font-size: 15px; font-weight: 700; display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.bp-h small { color: var(--muted); font-size: 12.5px; font-weight: 500; }
.bp-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column-reverse; position: relative; gap: 6px; }
.bp-list::before { content: ''; position: absolute; left: 19px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: linear-gradient(0deg, var(--pink, #d64da9), #8fb4ff); opacity: .45; }
.bp-row { position: relative; display: grid; grid-template-columns: 18px 58px minmax(0, 1fr); gap: 10px; align-items: start; padding: 9px 14px 9px 10px; border-radius: 14px; background: rgba(255, 255, 255, .5); border: 1px solid rgba(214, 77, 169, .12); font-size: 14px; }
.bp-row.review { background: rgba(226, 238, 255, .6); border-color: rgba(91, 127, 224, .2); }
.bp-row.next { border-color: rgba(91, 127, 224, .55); background: rgba(236, 244, 255, .9); }
.bp-row.skip { background: transparent; border-style: dashed; }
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
