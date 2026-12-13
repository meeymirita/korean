<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import KpBars from '@/components/korea-plan/KpBars.vue'
import { fmtNum, monthLabel } from '@/lib/koreaPlan'
import type { Pace, PlanDoc } from '@/lib/koreaPlan'

const LineChart = defineAsyncComponent(() => import('@/components/charts/LineChart.vue'))
const props = defineProps<{ doc: PlanDoc; pace: Pace[]; live: { passed: number; queue: number; bySection: { section: string; count: number }[]; words: number } }>()

const pr = computed(() => props.doc.progress)
const books = computed(() => pr.value?.books ?? [])
const colors = ['#d64da9', '#7863ff', '#2f7a52']
const share = computed(() => {
  const n = pr.value?.now
  return n?.books_total ? Math.round(((n.books_done ?? 0) / n.books_total) * 100) : null
})
const sectionRows = computed(() => props.live.bySection.map(r => ({ label: r.section, parts: [{ value: r.count, color: '#d64da9', title: 'тем' }], text: String(r.count) })))
const targets = computed(() => [
  { label: 'Сейчас в словаре', parts: [{ value: props.live.words, color: '#d64da9', title: 'слов' }], text: fmtNum(props.live.words) },
  ...(pr.value?.vocabulary_targets ?? []).map(t => ({ label: t.label, parts: [{ value: t.words, color: '#9aa6e8', title: 'слов' }], text: fmtNum(t.words) })),
])
const leftToMid = computed(() => {
  const t = pr.value?.vocabulary_targets ?? []
  const mid = (t.find(x => /средн/i.test(x.label)) ?? t[1] ?? t[t.length - 1])?.words
  return mid ? Math.max(0, mid - props.live.words) : null
})
const vocab = computed(() => {
  const h = pr.value?.vocabulary_history ?? []
  const today = new Date().toISOString().slice(0, 10)
  const pts = [...h.filter(x => x.date < today), { date: today, words: props.live.words }]
  return { labels: pts.map(x => x.date.slice(5).split('-').reverse().join('.')), series: [{ name: 'Слов в словаре', values: pts.map(x => x.words), color: '#d64da9' }] }
})
const timeline = computed(() => ({
  labels: books.value.map(b => b.book),
  series: props.pace.map((p, i) => ({ name: `${p.name}: книга за ${p.months} мес.`, values: books.value.map((_, k) => k * p.months), color: colors[i] ?? '#888' })),
}))
</script>

<template>
  <section id="kp-progress" class="kp-sec">
    <h2>Где я сейчас <small v-if="pr?.as_of">в файле на {{ pr.as_of }}; цифры про грамматику и слова считаются по сайту сейчас</small></h2>
    <div class="kp-live">
      <div class="kp-card"><small>Грамматик пройдено</small><b>{{ live.passed }}</b><span>впереди по книгам ещё {{ live.queue }}</span></div>
      <div class="kp-card"><small>Слов в словаре</small><b>{{ fmtNum(live.words) }}</b><span v-if="leftToMid !== null">до среднего уровня ещё {{ fmtNum(leftToMid) }}</span></div>
      <div v-if="pr?.now" class="kp-card"><small>Книг закончено</small><b>{{ pr.now.books_done }} из {{ pr.now.books_total }}</b><span v-if="share !== null">{{ share }}% пути до TOPIK 4</span></div>
    </div>

    <div class="kp-two">
      <div class="kp-box"><h3>Пройденная грамматика по разделам</h3><KpBars :rows="sectionRows" :fmt="String" /></div>
      <div class="kp-box"><h3>Словарь против учебного списка</h3><KpBars :rows="targets" :fmt="fmtNum" /></div>
    </div>
    <div v-if="vocab.labels.length > 1" class="kp-box wide"><LineChart title="Рост словаря" :labels="vocab.labels" :series="vocab.series" unit="слов" /></div>

    <h2 id="kp-when">Когда будет TOPIK 4</h2>
    <div class="kp-paces">
      <div v-for="(p, i) in pace" :key="p.id" class="kp-box">
        <h3><i :style="{ background: colors[i] }" />{{ p.name }}</h3>
        <span>книга за {{ p.months }} мес. · ≈ {{ p.grammarPerWeek }} грамматики в неделю</span>
        <dl>
          <div><dt>Книга 4B закончится</dt><dd>{{ monthLabel(p.book4b) }}</dd></div>
          <div><dt>Результат TOPIK 4</dt><dd><b>{{ monthLabel(p.topik4Result) }}</b></dd></div>
          <div><dt>Ближайший набор</dt><dd><b>{{ p.intake ?? 'позже списка наборов' }}</b></dd></div>
        </dl>
      </div>
    </div>
    <div v-if="books.length" class="kp-box wide"><LineChart title="Книги до 4 уровня: месяцев от начала отсчёта" :labels="timeline.labels" :series="timeline.series" unit="мес." /></div>

    <div v-if="books.length" class="kp-scroll">
      <table>
        <thead><tr><th>Книга</th><th>Уровень</th><th>После неё</th><th v-for="p in pace" :key="p.id">{{ p.name }}</th></tr></thead>
        <tbody>
          <tr v-for="(b, i) in books" :key="b.book"><td><b>{{ b.book }}</b></td><td>{{ b.level ?? '—' }}</td><td>{{ b.topik_after ?? '—' }}</td><td v-for="p in pace" :key="p.id">{{ monthLabel(p.done[i]!) }}</td></tr>
        </tbody>
      </table>
    </div>
    <div v-if="pr?.intakes?.length" class="kp-chips"><span v-for="i in pr.intakes" :key="i.intake" class="kp-chip"><b>{{ i.intake }}</b> подача с {{ monthLabel(i.apply_from) }}</span></div>
    <p v-if="pr?.assumption" class="kp-note">{{ pr.assumption }}</p>
  </section>
</template>

<style scoped>
h2 { margin: 26px 0 12px; font-size: 18px; }
h2 small { margin-left: 8px; font-size: 12px; font-weight: 500; color: var(--muted); }
h3 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 15px; }
h3 i { width: 10px; height: 10px; border-radius: 50%; }
.kp-live { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 14px; }
.kp-card { display: grid; gap: 4px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); box-shadow: var(--shadow); }
.kp-card small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--muted); text-transform: uppercase; }
.kp-card b { font-size: 26px; color: var(--pink, #d64da9); }
.kp-card span { font-size: 13px; color: var(--muted); }
.kp-two, .kp-paces { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; }
.kp-box { display: grid; gap: 8px; align-content: start; padding: 14px 16px; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
.kp-box.wide { margin-top: 14px; max-width: 620px; }
.kp-box > span { font-size: 13px; color: var(--muted); }
dl { margin: 0; display: grid; gap: 6px; }
dl div { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; }
dt { color: var(--muted); }
dd { margin: 0; text-align: right; }
.kp-scroll { margin-top: 14px; overflow-x: auto; border: 1px solid var(--line); border-radius: 16px; background: var(--surface); }
table { width: 100%; min-width: 520px; border-collapse: collapse; font-size: 14px; }
th { padding: 10px 12px; text-align: left; font-size: 11.5px; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); background: var(--gold-soft); white-space: nowrap; }
td { padding: 9px 12px; border-top: 1px solid var(--line-soft); }
.kp-chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.kp-chip { padding: 5px 12px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); font-size: 13px; }
.kp-note { margin: 10px 2px 0; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
</style>
