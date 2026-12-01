<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from '@/components/Icon.vue'
import StudyModal from '@/components/StudyModal.vue'
import LineChart from '@/components/charts/LineChart.vue'
import { GROUPS, groupShare, hardest, runTotal, variantStats, type Attempt, type ExamInfo, type Run } from '@/data/korean/topik-exams'
import { FORMAT, levelOf } from '@/data/korean/topik'

/** Окно со статистикой по вариантам: графики по попыткам, итоги, где теряются баллы, трудные вопросы и история (как окно графика в «Отчёте»). */
const props = defineProps<{ runs: Run[]; attempts: Attempt[]; exams: ExamInfo[] }>()
const emit = defineEmits<{ close: []; remove: [run: Run] }>()

const pick = ref<string>('all')
const side = ref<'runs' | 'hard'>('runs')
const shown = computed(() => props.runs.filter(r => pick.value === 'all' || r.exam === pick.value))
const shownAtt = computed(() => props.attempts.filter(a => pick.value === 'all' || a.exam === pick.value))
const label = (t: number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'numeric' })
const when = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const title = (id: string | null) => (id ? (props.exams.find(e => e.id === id)?.title ?? `${id}-я сессия`) : 'другой вариант')

const withL = computed(() => shown.value.filter(r => r.l !== null))
const totalChart = computed(() => ({ labels: withL.value.map(r => label(r.at)), series: [{ name: 'Итог из 200', values: withL.value.map(runTotal), color: '#d64da9' }, { name: 'Порог 2-го уровня', values: withL.value.map(() => FORMAT.level2), color: '#f3b93d' }, { name: 'Порог 1-го уровня', values: withL.value.map(() => FORMAT.level1), color: '#1f93cf' }] }))
const site = computed(() => shown.value.filter(r => r.lt !== null))
const partChart = computed(() => ({ labels: site.value.map(r => label(r.at)), series: [{ name: 'Чтение', values: site.value.map(r => r.r), color: '#d64da9' }, { name: 'На слух', values: site.value.map(r => r.l ?? 0), color: '#1f93cf' }, { name: 'По тексту', values: site.value.map(r => r.lt ?? 0), color: '#7a63e8' }] }))

const sum = computed(() => {
  const t = withL.value.map(runTotal)
  const lastSite = [...site.value].reverse().find(r => r.l! > 0 && r.lt! > 0)
  return {
    runs: shown.value.length,
    best: t.length ? Math.max(...t) : null,
    last: t.at(-1) ?? null,
    gap: lastSite ? lastSite.lt! - lastSite.l! : null,
    time: shown.value.reduce((n, r) => n + r.seconds, 0),
  }
})
const best = computed(() => {
  const b = withL.value.reduce<Run | null>((m, r) => (!m || runTotal(r) > runTotal(m) ? r : m), null)
  return b
})
const perVariant = computed(() => props.exams.map(e => variantStats(props.runs, e.id)).filter(v => v.runs))
const groups = computed(() => GROUPS.map(g => ({ ...g, share: groupShare(shownAtt.value, g) })))
const hard = computed(() => (pick.value === 'all' ? [] : (['a', 't', 'r'] as const).map(p => ({ part: p, name: p === 'a' ? 'На слух' : p === 't' ? 'По тексту' : 'Чтение', items: hardest(props.attempts, pick.value, p) })).filter(x => x.items.length)))
const hours = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} ч` : `${Math.round(s / 60)} мин`)
</script>

<template>
  <StudyModal name="ts" label="Статистика настоящих экзаменов TOPIK I" width="1560px" @close="emit('close')">
    <header class="rc-head">
      <div>
        <div class="rc-kick"><Icon name="chart" /> статистика · настоящие варианты</div>
        <h2>Экзамены TOPIK I: попытки и баллы</h2>
      </div>
    </header>

    <div class="ts-chips" role="group" aria-label="Вариант">
      <button type="button" :class="{ on: pick === 'all' }" @click="pick = 'all'">Все варианты</button>
      <button v-for="e in exams" :key="e.id" type="button" :class="{ on: pick === e.id }" @click="pick = e.id">{{ e.n }}-я</button>
    </div>

    <p v-if="!shown.length" class="empty">Попыток по этому варианту ещё нет.</p>
    <div v-else class="rc-cols">
      <div class="rc-left">
        <LineChart v-if="withL.length > 1" class="rc-chart" title="Итог по попыткам (из 200)" :labels="totalChart.labels" :series="totalChart.series" unit="балл." />
        <p v-else-if="withL.length === 1" class="ts-one">Пока одна попытка: {{ runTotal(withL[0]!) }} из 200. График появится со второй.</p>
        <LineChart v-if="site.length > 1" class="rc-chart ts-gap2" title="Блоки: слух, текст и чтение (из 100)" :labels="partChart.labels" :series="partChart.series" unit="балл." />

        <div class="rc-sum">
          <div class="a"><b>{{ sum.runs }}</b><small>попыток · {{ hours(sum.time) }} на сайте</small></div>
          <div class="b"><b>{{ sum.best ?? '—' }}</b><small>лучший итог из 200{{ sum.best !== null ? ` · ${levelOf(sum.best) ? levelOf(sum.best) + '-й уровень' : 'ниже 1-го' }` : '' }}</small></div>
          <div class="c"><b>{{ sum.last ?? '—' }}</b><small>последний итог</small></div>
          <div class="d"><b>{{ sum.gap === null ? '—' : (sum.gap > 0 ? '+' : '') + sum.gap }}</b><small>текст минус слух (последняя попытка с обоими)</small></div>
        </div>
        <p v-if="best" class="rc-best"><Icon name="goldstar" /> Рекорд: <b>{{ runTotal(best) }}</b> из 200, {{ title(best.exam) }}, {{ label(best.at) }}.</p>

        <section v-if="pick === 'all' && perVariant.length" class="ts-card">
          <h3>По вариантам</h3>
          <table>
            <thead><tr><th>Вариант</th><th>Попыток</th><th>Лучший</th><th>Последний</th><th>Слух</th><th>Текст</th><th>Чтение</th><th>Рост</th></tr></thead>
            <tbody>
              <tr v-for="v in perVariant" :key="v.exam">
                <th>{{ title(v.exam) }}</th><td>{{ v.runs }}</td><td>{{ v.best ?? '—' }}</td><td>{{ v.last ?? '—' }}</td><td>{{ v.lastL ?? '—' }}</td><td>{{ v.lastLt ?? '—' }}</td><td>{{ v.lastR ?? '—' }}</td>
                <td :class="{ up: (v.delta ?? 0) > 0, down: (v.delta ?? 0) < 0 }">{{ v.delta === null ? '—' : (v.delta > 0 ? '+' : '') + v.delta }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-if="shownAtt.length" class="ts-card">
          <h3>Где теряются баллы</h3>
          <p class="ts-hint">Доля верных ответов по типам вопросов за все попытки на сайте{{ pick === 'all' ? '' : ' этого варианта' }} (на слух).</p>
          <div v-for="g in groups" :key="g.id" class="ts-bar">
            <span>{{ g.label }}</span>
            <i><u :style="{ width: (g.share ?? 0) * 100 + '%' }" :class="{ weak: (g.share ?? 1) < 0.5 }" /></i>
            <b>{{ g.share === null ? '—' : Math.round(g.share * 100) + '%' }}</b>
          </div>
        </section>

        <div class="rc-tip">
          <Icon name="bulb" />
          <p>Розовая линия — итог из 200 (слух + чтение), жёлтая и синяя — пороги 2-го и 1-го уровней. Если «по тексту» заметно выше «на слух», слова и грамматика уже знакомы, не хватает привычки к звуку. Наведи курсор на график, чтобы увидеть цифры.</p>
        </div>
      </div>

      <aside class="rc-right" aria-label="Список">
        <div class="rc-rh">
          <h3>{{ side === 'runs' ? 'Попытки' : 'Трудные вопросы' }}</h3>
          <div class="rc-seg" role="group" aria-label="Что показать">
            <button type="button" :class="{ on: side === 'runs' }" @click="side = 'runs'">Попытки · {{ shown.length }}</button>
            <button type="button" :class="{ on: side === 'hard' }" @click="side = 'hard'">Трудные вопросы</button>
          </div>
        </div>
        <ul v-if="side === 'runs'" class="rc-list">
          <li v-for="r in [...shown].reverse()" :key="r.key" class="ok">
            <span class="rc-mark" aria-hidden="true">{{ r.src === 'site' ? '✎' : '✓' }}</span>
            <div>
              <b>{{ r.l !== null ? runTotal(r) + ' из 200' : 'чтение ' + r.r }} <small class="lv">{{ r.l !== null ? (levelOf(runTotal(r)) ? levelOf(runTotal(r)) + '-й уровень' : 'ниже 1-го') : '' }}</small></b>
              <span class="rc-ans">{{ title(r.exam) }} · слух <i>{{ r.l ?? '—' }}</i><template v-if="r.lt !== null"> · текст <i>{{ r.lt }}</i></template> · чтение <i>{{ r.r }}</i></span>
              <time>{{ when(r.at) }}{{ r.src === 'manual' ? ' · записано вручную' : '' }}</time>
            </div>
            <button type="button" class="ts-del" :aria-label="`Удалить запись от ${when(r.at)}`" @click="emit('remove', r)">✕</button>
          </li>
        </ul>
        <div v-else class="ts-hard">
          <p v-if="pick === 'all'" class="rc-none">Выбери один вариант сверху: трудные вопросы считаются по его попыткам.</p>
          <p v-else-if="!hard.length" class="rc-none">Нужно хотя бы две попытки по этому варианту.</p>
          <template v-else>
            <section v-for="h in hard" :key="h.part">
              <h4>{{ h.name }}</h4>
              <ul class="rc-list">
                <li v-for="x in h.items" :key="x.q" class="bad"><span class="rc-mark" aria-hidden="true">{{ x.q }}</span><div><b>вопрос {{ x.q }}</b><span class="rc-ans">неверно или пропущено {{ x.wrong }} из {{ x.of }} раз</span></div></li>
              </ul>
            </section>
          </template>
        </div>
      </aside>
    </div>
  </StudyModal>
</template>

<style>
.ts-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 14px; }
.study .ts-chips button { padding: 6px 14px; border: 1px solid rgba(143, 124, 240, .25); border-radius: 99px; background: rgba(255, 255, 255, .7); color: var(--ink); font: inherit; font-size: 13px; cursor: pointer; }
.study .ts-chips button.on { background: var(--pink); border-color: var(--pink); color: #fff; }
.ts .ts-gap2 { margin-top: 12px; }
.ts-one { margin: 0 0 10px; padding: 12px 14px; border-radius: 16px; background: rgba(143, 124, 240, .08); font-size: 14px; }
.ts-card { margin: 12px 0; padding: 14px 16px; border-radius: 20px; background: rgba(255, 255, 255, .8); border: 1px solid rgba(143, 124, 240, .18); }
.ts-card h3 { margin: 0 0 6px; font-size: 16px; color: var(--ink); }
.ts-card table { width: 100%; border-collapse: collapse; font-size: 13px; }
.ts-card th, .ts-card td { padding: 5px 8px 5px 0; text-align: left; font-weight: 500; border-bottom: 1px dashed rgba(143, 124, 240, .2); }
.ts-card thead th { color: var(--muted); font-size: 11.5px; }
.ts-card tbody th { font-weight: 700; }
.ts-card .up { color: #2c7a4b; font-weight: 700; } .ts-card .down { color: #c23b86; font-weight: 700; }
.ts-hint { margin: 0 0 8px; font-size: 12.5px; color: var(--muted); }
.ts-bar { display: grid; grid-template-columns: minmax(150px, 260px) 1fr 44px; gap: 10px; align-items: center; margin: 5px 0; font-size: 13px; }
.ts-bar i { height: 10px; border-radius: 99px; background: rgba(143, 124, 240, .15); overflow: hidden; }
.ts-bar u { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, #ffb3da, #d64da9); transition: width .8s; }
.ts-bar u.weak { background: linear-gradient(90deg, #ffd0a8, #e0793b); }
.ts-bar b { text-align: right; }
.ts .lv { font-weight: 500; color: var(--muted); font-size: 11.5px; }
.ts .rc-list li { position: relative; align-items: flex-start; }
.ts .rc-list li > div { flex: 1; }
.study .ts-del { margin-left: auto; width: 24px; height: 24px; border: 0; border-radius: 50%; background: none; color: var(--muted); cursor: pointer; }
.study .ts-del:hover { background: rgba(214, 77, 169, .15); color: var(--pink); }
.ts-hard h4 { margin: 10px 0 4px; font-size: 13px; color: var(--muted); }
.ts .rc-box h2 { margin: 4px 0 0; font-size: 24px; color: var(--ink); }
@media (max-width: 640px) { .ts-bar { grid-template-columns: 1fr 44px; } .ts-bar i { grid-column: 1 / -1; order: 3; } .ts-card { overflow-x: auto; } }
</style>
