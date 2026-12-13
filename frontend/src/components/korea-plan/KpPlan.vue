<script setup lang="ts">
import { computed } from 'vue'
import type { PlanDoc, PlanParams } from '@/lib/koreaPlan'

const props = defineProps<{ doc: PlanDoc; p: PlanParams }>()
const tone = (s?: string) => (s === 'Критический' ? 'bad' : s === 'Высокий' ? 'mid' : 'low')
const state = (s?: string) => (s === 'Готово' ? 'ok' : s === 'В работе' ? 'mid' : 'low')
const params = computed(() => Object.values(props.doc.params))
</script>

<template>
  <section id="kp-plan" class="kp-sec">
    <h2 v-if="doc.plan?.length">План по полугодиям</h2>
    <div v-if="doc.plan?.length" class="kp-scroll">
      <table class="plan">
        <thead><tr><th>Период</th><th>Корейский</th><th>Поступление и деньги</th><th>Приоритет</th><th>Статус</th></tr></thead>
        <tbody>
          <tr v-for="r in doc.plan ?? []" :key="r.period">
            <td><b>{{ r.period }}</b></td><td>{{ r.korean }}</td><td>{{ r.admission_money }}<small v-if="r.notes"><br>{{ r.notes }}</small></td>
            <td><span class="chip" :class="tone(r.priority)">{{ r.priority ?? '—' }}</span></td>
            <td><span class="chip" :class="state(r.status)">{{ r.status ?? '—' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <template v-if="doc.check_more?.length">
      <h2>Ещё проверить</h2>
      <div class="kp-grid">
        <div v-for="c in doc.check_more" :key="c.name" class="kp-box">
          <h3>{{ c.name }}</h3>
          <p v-if="c.known"><b>Известно:</b> {{ c.known }}</p>
          <p v-if="c.missing"><b>Не хватает:</b> {{ c.missing }}</p>
          <a v-if="c.url" :href="c.url" target="_blank" rel="noopener noreferrer">Открыть источник ↗</a>
        </div>
      </div>
    </template>

    <template v-if="doc.questions?.length">
      <h2>Вопросы вузам</h2>
      <ol class="kp-q">
        <li v-for="(q, i) in doc.questions" :key="i"><small v-if="q.to">{{ q.to }}</small><b>{{ q.question }}</b><span v-if="q.why">{{ q.why }}</span></li>
      </ol>
    </template>

    <template v-if="doc.sources?.length">
      <h2>Источники</h2>
      <ul class="kp-src">
        <li v-for="s in doc.sources" :key="s.url"><a :href="s.url" target="_blank" rel="noopener noreferrer">{{ s.title }} ↗</a></li>
      </ul>
    </template>

    <h2 v-if="params.length">Параметры модели</h2>
    <div v-if="params.length" class="kp-scroll">
      <table>
        <thead><tr><th>Параметр</th><th>Значение</th><th>Откуда</th></tr></thead>
        <tbody>
          <tr v-for="x in params" :key="x.label"><td>{{ x.label }}</td><td><b>{{ x.value }}</b></td><td class="src">{{ x.source }}</td></tr>
        </tbody>
      </table>
    </div>
    <p class="kp-note">Сверху менять можно четыре вводных; остальные правит файл (`docs/korea-plan.md`) при следующей отправке.</p>
  </section>
</template>

<style scoped>
h2 { margin: 26px 0 12px; font-size: 18px; }
h3 { margin: 0 0 8px; font-size: 15px; }
.kp-scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
table { width: 100%; min-width: 640px; border-collapse: collapse; font-size: 14px; }
table.plan { min-width: 860px; }
th { padding: 10px 12px; text-align: left; font-size: 11.5px; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); background: var(--gold-soft); white-space: nowrap; }
td { padding: 10px 12px; border-top: 1px solid var(--line-soft); vertical-align: top; line-height: 1.45; }
td small { color: var(--muted); }
.src { color: var(--muted); font-size: 13px; }
.chip { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12.5px; font-weight: 700; white-space: nowrap; background: rgba(120, 120, 150, .12); color: var(--muted); }
.chip.bad { background: var(--bad-bg); color: var(--bad); }
.chip.mid { background: rgba(200, 150, 40, .15); color: #8a6414; }
.chip.ok { background: var(--ok-bg); color: var(--ok); }
.kp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.kp-box { padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.kp-box p { margin: 4px 0; font-size: 14px; line-height: 1.45; }
.kp-box a, .kp-src a { color: var(--gold); font-weight: 600; font-size: 14px; }
.kp-q { margin: 0; padding-left: 24px; display: grid; gap: 12px; }
.kp-q li { line-height: 1.45; }
.kp-q small { display: block; font-size: 12px; font-weight: 700; color: var(--pink, #d64da9); letter-spacing: .03em; }
.kp-q b { display: block; font-size: 14.5px; }
.kp-q span { display: block; font-size: 13px; color: var(--muted); }
.kp-src { margin: 0; padding-left: 20px; display: grid; gap: 6px; overflow-wrap: anywhere; }
.kp-note { margin: 8px 2px 0; font-size: 12.5px; color: var(--muted); }
</style>
