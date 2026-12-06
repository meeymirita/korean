<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import KguPractice from '@/components/korean/KguPractice.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { useQueryParam } from '@/composables/useQueryParam'
import { G } from '@/data/korean/grammar'
import LessonTexts from '@/components/korean/LessonTexts.vue'
import { ALL_LESSONS, lessonOf, lessonTexts, lessonTopic } from '@/data/korean/lessons'
import { KGU_PASS, useKguStore } from '@/stores/kgu'

/**
 * Уроки по темам грамматики: список ближайших тем книги и окно урока (правило, примеры, задания, разбор ошибок).
 * Окно то же, что у «Закрепить тему» учебника KGU (`KguPractice`); адрес `?c=<id карточки>` открывает урок, чтобы он переживал обновление.
 */
const kgu = useKguStore()
const { open } = useGrammarModal()
const cardId = useQueryParam('c', '', ['', ...ALL_LESSONS.map(l => l.card)])
const card = (id: string) => G.find(g => g.id === id)

const rows = computed(() =>
  ALL_LESSONS.map(l => {
    const c = card(l.card)
    const tries = kgu.history.filter(h => h.id === l.id)
    const best = tries.length ? Math.max(...tries.map(h => Math.round((h.right / h.total) * 100))) : null
    return { l, ko: c?.ko ?? l.card, ru: c?.ru ?? '', ahead: !!c?.ahead, ok: c?.st === 'ok', done: kgu.isDone(l.id), best, tries: tries.length }
  }),
)
/**
 * Все темы книг 1A и 1B (карточки с `bk` вида «6-2 ③» и «1B 9-1 ②») по порядку книги, по единицам: у части есть готовый урок, у остальных пока только карточка.
 * Единицы 1A идут первыми (1–8), потом 1B (9–16); карточки второго уровня «2A …» сюда не входят.
 */
const CIRC = '①②③④⑤⑥'
const BK = /^(?:(1B)\s+)?(\d+)-(\d+)\s*([①-⑥])?/
const orderOf = (bk: string) => {
  const m = BK.exec(bk)
  return m ? (m[1] ? 1_000_000 : 0) + Number(m[2]) * 1000 + Number(m[3]) * 100 + (CIRC.indexOf(m[4] ?? '①') + 1) : 0
}
const bookOf = (bk: string) => (bk.startsWith('1B') ? '1B' : '1A')
const units = computed(() => {
  const lessons = new Map(rows.value.map(r => [r.l.card, r]))
  const cards = G.filter(g => g.bk && BK.test(g.bk)).sort((a, b) => orderOf(a.bk!) - orderOf(b.bk!))
  const out: Array<{ book: string; unit: number; items: Array<{ c: (typeof cards)[number]; r?: (typeof rows.value)[number] }> }> = []
  for (const c of cards) {
    const unit = Math.floor((orderOf(c.bk!) % 1_000_000) / 1000)
    let u = out.find(x => x.unit === unit)
    if (!u) out.push((u = { book: bookOf(c.bk!), unit, items: [] }))
    u.items.push({ c, r: lessons.get(c.id) })
  }
  return out
})
const lessonCount = computed(() => rows.value.length)
/** две вкладки, как в грамматике: книга 1A и книга 1B (адрес `?b=1B`, чтобы выбор переживал обновление) */
const book = useQueryParam('b', '1A', ['1A', '1B'])
const BOOKS = [
  { id: '1A', sub: 'единицы 1–8' },
  { id: '1B', sub: 'единицы 9–16' },
] as const
const bookUnits = computed(() => units.value.filter(u => u.book === book.value))
const bookCount = (id: string) => units.value.filter(u => u.book === id).reduce((n, u) => n + u.items.length, 0)
const current = computed(() => rows.value.find(r => r.l.card === cardId.value) ?? null)
/** Что открыто в уроке: вкладка чтения или этап заданий. Диалог и рассказ рядом нужны только на вкладке «Правило», на остальных страница занимает всю ширину. */
const lessonView = ref('rule')
const showSide = computed(() => !!current.value && lessonTexts(current.value.l.id).length > 0 && lessonView.value === 'rule')
onMounted(() => void kgu.load())
</script>

<template>
  <div class="wrap">
    <SectionHead id="lesson" />
    <div v-if="current" class="cols" :class="{ solo: !showSide }">
      <KguPractice
        :key="current.l.id"
        :topic="lessonTopic(current.l, current.ko)"
        :lesson="lessonOf(current.l)"
        :has-page="false"
        back-label="К урокам"
        :rule-card="current.l.card"
        @back="cardId = ''"
        @view="lessonView = $event"
      />
      <LessonTexts v-if="showSide" :key="'t' + current.l.id" :texts="lessonTexts(current.l.id)" class="side" />
    </div>
    <template v-else>
      <p class="intro">Темы книг 1A и 1B по единицам, книга выбирается вкладкой. У тем с готовым уроком есть кнопка «Начать урок»: коротко правило и примеры, потом задания (выбрать форму, вписать, собрать предложение, найти ошибку). Это подготовка к занятию с Лерой. Тема попадёт в «Сегодня» и в игры, только когда ты отметишь карточку пройденной.</p>
      <p v-if="kgu.error" class="err">Не получилось загрузить результаты: {{ kgu.error }}</p>
      <div class="books" role="tablist">
        <button v-for="b in BOOKS" :key="b.id" type="button" role="tab" :aria-selected="book === b.id" class="bookTab" :class="{ on: book === b.id }" @click="book = b.id">
          <b>{{ b.id }}</b><small>{{ b.sub }} · {{ bookCount(b.id) }} тем</small>
        </button>
        <span class="count">уроки готовы к {{ lessonCount }}</span>
      </div>
      <section v-for="u in bookUnits" :key="u.unit" class="unit" :class="'bk-' + u.book">
        <h2>Единица {{ u.unit }}</h2>
        <div class="list">
          <article v-for="{ c, r } in u.items" :key="c.id" class="item" :class="{ done: r?.done, soon: !r }">
            <small>{{ c.bk!.replace(/^1B\s+/, '') }}</small>
            <h3>{{ c.ko }}</h3>
            <p>{{ c.ru }}</p>
            <p class="stat">
              <template v-if="!r">урок готовится</template>
              <template v-else-if="r.done">✓ пройден</template>
              <template v-else-if="r.tries">лучший результат {{ r.best }}% (нужно {{ Math.round(KGU_PASS * 100) }}%)</template>
              <template v-else>ещё не проходил(а)</template>
            </p>
            <div class="acts">
              <button v-if="r" type="button" class="go" @click="cardId = r.l.card">{{ r.tries ? 'Ещё раз' : 'Начать урок' }}</button>
              <button type="button" class="ghost" @click="open(c.id)">Карточка</button>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.cols { display: flex; flex-direction: column; gap: 14px; }
.cols :deep(.kp) { width: 100%; }
@media (min-width: 1160px) {
  .cols { display: grid; grid-template-columns: minmax(0, 760px) minmax(340px, 1fr); align-items: start; gap: 22px; max-width: 1280px; }
  .cols.solo { grid-template-columns: minmax(0, 1fr); }
  .side { margin-top: 14px; }
}
.intro { margin: 14px 0 0; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.err { margin: 10px 0 0; color: #b3425f; font-size: 14px; }
.books { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 14px 0 0; }
.bookTab { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: inherit; font: inherit; text-align: left; cursor: pointer; transition: border-color .15s, background .15s; }
.bookTab b { font-size: 17px; }
.bookTab small { color: var(--muted); font-size: 12.5px; }
.bookTab:hover { border-color: var(--gold); }
.bookTab.on { border-color: var(--gold); background: var(--gold-soft); }
.count { margin-left: auto; font-size: 13px; font-weight: 600; color: var(--muted); }
.unit { margin-top: 22px; }
.unit h2 { margin: 0; padding-bottom: 6px; border-bottom: 2px solid var(--line); font-size: 18px; color: #3d3a66; }
.item.soon { background: transparent; border-style: dashed; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); gap: 12px; margin-top: 16px; }
.item { display: flex; flex-direction: column; gap: 6px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.item.done { border-color: var(--pink); background: var(--gold-soft); }
.item small { font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--gold); }
.item h3 { margin: 0; font-family: var(--ko); font-size: 22px; }
.item p { margin: 0; font-size: 14px; line-height: 1.45; }
.stat { color: var(--muted); font-size: 13px; }
.acts { display: flex; gap: 8px; margin-top: 8px; }
.go, .ghost { padding: 8px 16px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; }
.go { background: var(--pink); border-color: var(--pink); color: #fff; }
.go:hover, .ghost:hover { border-color: var(--gold); }
</style>
