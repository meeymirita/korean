<script setup lang="ts">
import { computed } from 'vue'
import type { PlanDoc } from '@/lib/koreaPlan'

const props = defineProps<{ doc: PlanDoc; live: { passed: number; words: number; books: { book: string; ok: number; all: number }[] }; rate: { date: string; rub1000: number; stale?: boolean } | null }>()

/** Вводные, у которых в источнике стоит допущение, сценарий или «с твоих слов»: их подтвердить нечем. */
const assumed = computed(() => Object.values(props.doc.params).filter(x => /допущени|с твоих слов|сценарий|запас/i.test(x.source ?? '')))
const withSource = computed(() => props.doc.universities.filter(u => u.source_url).length)
const old = computed(() => props.doc.universities.filter(u => (u.tariff_year ?? 0) < 2026))
const checked = computed(() => (props.doc.meta.checked ?? '').split('-').reverse().join('.'))
const books = computed(() => props.live.books.map(b => `${b.book} ${b.ok} из ${b.all}`).join(', '))
</script>

<template>
  <section class="kt">
    <h2>Что подтверждено, а что допущение</h2>
    <div class="kt-grid">
      <div class="kt-box live">
        <h3>С сайта и из API сейчас</h3>
        <ul>
          <li>Грамматика: пройдено {{ live.passed }} тем, по книгам {{ books }} (карточки сайта)</li>
          <li>Слова в словаре: {{ live.words }}</li>
          <li v-if="rate">Курс ЦБ: ₽ {{ String(rate.rub1000).replace('.', ',') }} за ₩1 000 на {{ rate.date }} (Банк России<template v-if="rate.stale">, сайт ЦБ сейчас не ответил, взят прежний</template>)</li>
          <li v-else>Курс ЦБ сейчас не получен, взят из файла</li>
        </ul>
      </div>
      <div class="kt-box calc">
        <h3>Считает сайт по формулам</h3>
        <ul>
          <li>Прогноз на 4 семестра, первый семестр с TOPIK 3 и 4, итог без скидки с условием</li>
          <li>Подработка, деньги для визы в рублях</li>
          <li>Даты книг, результат TOPIK 4, ближайший набор</li>
        </ul>
      </div>
      <div class="kt-box guide">
        <h3>Из гайдов и сайтов вузов</h3>
        <ul>
          <li>Тарифы, скидки, условия, язык, виза, общежития, GKS: ссылка на источник есть у {{ withSource }} вузов из {{ doc.universities.length }}, сверено {{ checked }}</li>
          <li v-if="old.length">Старше 2026 года: {{ old.map(u => `${u.name} (${u.tariff_year})`).join(', ') }}, перепроверить</li>
          <li>Сами гайды сайт не обновляет: при новом наборе данные присылаются заново</li>
        </ul>
      </div>
      <div class="kt-box guess">
        <h3>Допущения и твои слова, источником не подтверждены</h3>
        <ul>
          <li v-for="a in assumed" :key="a.label">{{ a.label }}: <b>{{ a.value }}</b><small> {{ a.source }}</small></li>
          <li v-if="doc.profile">Моё положение: образование, диплом и достижения записаны с твоих слов</li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
h2 { margin: 24px 0 12px; font-size: 18px; }
h3 { margin: 0 0 8px; font-size: 15px; }
.kt-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.kt-box { padding: 14px 16px; border: 1px solid var(--line); border-left-width: 4px; border-radius: 16px; background: var(--surface); }
.kt-box.live { border-left-color: var(--ok); }
.kt-box.calc { border-left-color: #7863ff; }
.kt-box.guide { border-left-color: #9aa6e8; }
.kt-box.guess { border-left-color: #c89628; }
ul { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13.5px; line-height: 1.45; }
small { color: var(--muted); font-size: 12px; }
</style>
