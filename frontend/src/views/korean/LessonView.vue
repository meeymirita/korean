<script setup lang="ts">
import { computed, onMounted } from 'vue'
import KguPractice from '@/components/korean/KguPractice.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { useQueryParam } from '@/composables/useQueryParam'
import { G } from '@/data/korean/grammar'
import LessonTexts from '@/components/korean/LessonTexts.vue'
import { GRAMMAR_LESSONS, lessonOf, lessonTexts, lessonTopic } from '@/data/korean/lessons'
import { KGU_PASS, useKguStore } from '@/stores/kgu'

/**
 * Уроки по темам грамматики: список ближайших тем книги и окно урока (правило, примеры, задания, разбор ошибок).
 * Окно то же, что у «Закрепить тему» учебника KGU (`KguPractice`); адрес `?c=<id карточки>` открывает урок, чтобы он переживал обновление.
 */
const kgu = useKguStore()
const { open } = useGrammarModal()
const cardId = useQueryParam('c', '', ['', ...GRAMMAR_LESSONS.map(l => l.card)])
const card = (id: string) => G.find(g => g.id === id)

const rows = computed(() =>
  GRAMMAR_LESSONS.map(l => {
    const c = card(l.card)
    const tries = kgu.history.filter(h => h.id === l.id)
    const best = tries.length ? Math.max(...tries.map(h => Math.round((h.right / h.total) * 100))) : null
    return { l, ko: c?.ko ?? l.card, ru: c?.ru ?? '', ahead: !!c?.ahead, ok: c?.st === 'ok', done: kgu.isDone(l.id), best, tries: tries.length }
  }),
)
const current = computed(() => rows.value.find(r => r.l.card === cardId.value) ?? null)
onMounted(() => void kgu.load())
</script>

<template>
  <div class="wrap">
    <SectionHead id="lesson" />
    <div v-if="current" class="cols">
      <KguPractice
        :key="current.l.id"
        :topic="lessonTopic(current.l, current.ko)"
        :lesson="lessonOf(current.l)"
        :has-page="false"
        back-label="К урокам"
        @back="cardId = ''"
      />
      <LessonTexts :key="'t' + current.l.id" :texts="lessonTexts(current.l.id)" class="side" />
    </div>
    <template v-else>
      <p class="intro">Уроки к ближайшим темам книги: коротко правило и примеры, потом задания (выбрать форму, вписать, собрать предложение, найти ошибку). Это подготовка к занятию с Лерой. Тема попадёт в «Сегодня» и в игры, только когда ты отметишь карточку пройденной.</p>
      <p v-if="kgu.error" class="err">Не получилось загрузить результаты: {{ kgu.error }}</p>
      <div class="list">
        <article v-for="r in rows" :key="r.l.id" class="item" :class="{ done: r.done }">
          <small>{{ r.l.unit }}</small>
          <h3>{{ r.ko }}</h3>
          <p>{{ r.ru }}</p>
          <p class="stat">
            <template v-if="r.done">✓ пройден</template>
            <template v-else-if="r.tries">лучший результат {{ r.best }}% (нужно {{ Math.round(KGU_PASS * 100) }}%)</template>
            <template v-else>ещё не проходил(а)</template>
          </p>
          <div class="acts">
            <button type="button" class="go" @click="cardId = r.l.card">{{ r.tries ? 'Ещё раз' : 'Начать урок' }}</button>
            <button type="button" class="ghost" @click="open(r.l.card)">Карточка</button>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

<style scoped>
.cols { display: flex; flex-direction: column; gap: 14px; }
.cols :deep(.kp) { width: 100%; }
@media (min-width: 1160px) {
  .cols { display: grid; grid-template-columns: minmax(0, 760px) minmax(300px, 1fr); align-items: start; gap: 22px; max-width: 1240px; }
  .side { position: sticky; top: 16px; margin-top: 14px; max-height: calc(100vh - 32px); overflow-y: auto; }
}
.intro { margin: 14px 0 0; color: var(--muted); font-size: 14.5px; line-height: 1.5; }
.err { margin: 10px 0 0; color: #b3425f; font-size: 14px; }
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
