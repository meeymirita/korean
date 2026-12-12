<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted } from 'vue'
/** График грузится по требованию: библиотека рисования не нужна, пока его нет на экране. */
const LineChart = defineAsyncComponent(() => import('@/components/charts/LineChart.vue'))

type Check = { at: number; ok: string[]; skipped: string[]; wrong: string[] }
const props = defineProps<{ title: string; checks: Check[]; labels: Map<string, string> }>()
const emit = defineEmits<{ close: [] }>()

const total = (c: Check) => c.ok.length + c.skipped.length + c.wrong.length
const pct = (c: Check) => (total(c) ? Math.round((c.ok.length / total(c)) * 100) : 0)
const fmt = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const short = (t: number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'numeric' })

/** от старых к новым: для графика */
const asc = computed(() => [...props.checks].reverse())
const best = computed(() => Math.max(0, ...props.checks.map(pct)))
const avg = computed(() => (props.checks.length ? Math.round(props.checks.reduce((s, c) => s + pct(c), 0) / props.checks.length) : 0))
const trend = computed(() => (props.checks.length > 1 ? pct(props.checks[0]!) - pct(props.checks[1]!) : null))

/** Слова, на которых чаще всего не получалось: «не знаю» и ошибки по всем проверкам. */
const weak = computed(() => {
  const m = new Map<string, { skip: number; wrong: number; seen: number }>()
  const row = (k: string) => m.get(k) ?? m.set(k, { skip: 0, wrong: 0, seen: 0 }).get(k)!
  for (const c of props.checks) {
    for (const k of c.ok) row(k).seen++
    for (const k of c.skipped) { const r = row(k); r.skip++; r.seen++ }
    for (const k of c.wrong) { const r = row(k); r.wrong++; r.seen++ }
  }
  return [...m.entries()]
    .filter(([, r]) => r.skip + r.wrong > 0)
    .sort((a, b) => b[1].skip + b[1].wrong - (a[1].skip + a[1].wrong) || b[1].skip - a[1].skip)
    .slice(0, 30)
})
/** Слова, которые были «не знаю» или с ошибкой раньше, а в последней проверке пошли верно. */
const learned = computed(() => {
  const last = props.checks[0]
  if (!last || props.checks.length < 2) return [] as string[]
  const was = new Set(props.checks.slice(1).flatMap(c => [...c.skipped, ...c.wrong]))
  return last.ok.filter(k => was.has(k))
})

/** Подписи оси: день.месяц; у двух проверок в один день к подписи добавляется пробел, чтобы они были разными */
const axis = computed(() => {
  const seen = new Set<string>()
  return asc.value.map(c => {
    let l = short(c.at)
    while (seen.has(l)) l += ' '
    seen.add(l)
    return l
  })
})
const pctSeries = computed(() => [{ name: 'Правильно, %', values: asc.value.map(pct), color: '#8f7cf0' }])
const mixSeries = computed(() => [
  { name: 'Правильно', values: asc.value.map(c => c.ok.length), color: '#4fb98f' },
  { name: 'Не знаю', values: asc.value.map(c => c.skipped.length), color: '#f0b04a' },
  { name: 'Неверно', values: asc.value.map(c => c.wrong.length), color: '#ee6f9c' },
])

const onKey = (e: KeyboardEvent) => e.key === 'Escape' && emit('close')
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="fh-back" @click="emit('close')"></div>
    <aside class="fh study sky" role="dialog" aria-modal="true" aria-label="История прохождений">
      <header class="fh-head">
        <div><small>История прохождений</small><h2>{{ title }}</h2></div>
        <button type="button" class="fh-x" aria-label="Закрыть" @click="emit('close')">✕</button>
      </header>
      <div class="fh-body">
        <p v-if="!checks.length" class="fh-empty">Пока нет ни одной полной проверки этой группы. Пройди «Полную проверку» до итога: она сохранится здесь.</p>
        <template v-else>
          <div class="fh-sum">
            <div><b>{{ checks.length }}</b><span>проверок</span></div>
            <div><b>{{ pct(checks[0]!) }}%</b><span>последняя<template v-if="trend !== null"> ({{ trend > 0 ? '+' : '' }}{{ trend }})</template></span></div>
            <div><b>{{ best }}%</b><span>лучшая</span></div>
            <div><b>{{ avg }}%</b><span>в среднем</span></div>
          </div>

          <LineChart v-if="asc.length > 1" class="fh-ch" title="Доля правильных ответов" :labels="axis" :series="pctSeries" unit="%" />
          <LineChart v-if="asc.length > 1" class="fh-ch" title="Из чего состоит проверка" :labels="axis" :series="mixSeries" unit="слов" />
          <p v-else class="fh-empty">График появится после второй проверки.</p>

          <template v-if="learned.length">
            <h3>Выучились с прошлого раза ({{ learned.length }})</h3>
            <p class="fh-words"><span v-for="k in learned" :key="k"><b class="ko">{{ k }}</b> {{ labels.get(k) ?? '' }}</span></p>
          </template>

          <template v-if="weak.length">
            <h3>Чаще всего не получалось</h3>
            <ul class="fh-weak">
              <li v-for="[k, r] in weak" :key="k">
                <b class="ko">{{ k }}</b><span>{{ labels.get(k) ?? '' }}</span>
                <em>не знаю {{ r.skip }} · неверно {{ r.wrong }} · из {{ r.seen }}</em>
              </li>
            </ul>
          </template>

          <h3>По датам</h3>
          <details v-for="(c, i) in checks" :key="c.at" class="fh-item" :open="i === 0">
            <summary>
              <b>{{ fmt(c.at) }}</b>
              <span class="fh-mini"><i class="ok" :style="{ flex: c.ok.length }"></i><i class="skip" :style="{ flex: c.skipped.length }"></i><i class="wrong" :style="{ flex: c.wrong.length }"></i></span>
              <span>{{ pct(c) }}% · {{ c.ok.length }} / {{ c.skipped.length }} / {{ c.wrong.length }}</span>
            </summary>
            <div v-if="c.skipped.length" class="fh-grp"><h4>Не знаю ({{ c.skipped.length }})</h4><p class="fh-words"><span v-for="k in c.skipped" :key="k"><b class="ko">{{ k }}</b> {{ labels.get(k) ?? '' }}</span></p></div>
            <div v-if="c.wrong.length" class="fh-grp"><h4>Неверно ({{ c.wrong.length }})</h4><p class="fh-words"><span v-for="k in c.wrong" :key="k"><b class="ko">{{ k }}</b> {{ labels.get(k) ?? '' }}</span></p></div>
            <div v-if="c.ok.length" class="fh-grp"><h4>Правильно ({{ c.ok.length }})</h4><p class="fh-words"><span v-for="k in c.ok" :key="k"><b class="ko">{{ k }}</b> {{ labels.get(k) ?? '' }}</span></p></div>
          </details>
        </template>
      </div>
    </aside>
  </Teleport>
</template>

<style>
.fh-back { position: fixed; inset: 0; z-index: 54; background: rgba(32, 38, 92, .4); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
.study.fh { position: fixed; top: 0; right: 0; bottom: 0; left: auto; z-index: 55; width: min(52vw, 760px); min-width: min(440px, 100vw); min-height: 0; display: flex; flex-direction: column;
  background: linear-gradient(160deg, #fff 0%, #fdf3fb 55%, #eef4ff 100%); border-left: 1px solid #fff; border-radius: 28px 0 0 28px; box-shadow: -24px 0 60px -20px rgba(80, 70, 160, .5); }
.fh-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 22px 26px 14px; }
.fh-head small { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #8f7cf0; font-weight: 700; }
.fh-head h2 { margin: 4px 0 0; font-size: 28px; line-height: 1.1; }
.fh-x { flex: none; width: 34px; height: 34px; border: 0; border-radius: 50%; background: rgba(143, 124, 240, .12); color: var(--muted); cursor: pointer; }
.fh-x:hover { background: rgba(214, 77, 169, .18); color: #d64da9; }
.fh-body { flex: 1; overflow-y: auto; padding: 0 26px 30px; display: flex; flex-direction: column; gap: 14px; }
.fh h3 { margin: 10px 0 0; font-size: 20px; }
.fh h4 { margin: 10px 0 4px; font-size: 13px; color: var(--muted); font-family: inherit; font-weight: 600; }
.fh-empty { color: var(--muted); margin: 6px 0; }
.fh-sum { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.fh-sum div { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 14px 6px; background: rgba(255, 255, 255, .85); border: 1px solid rgba(143, 124, 240, .22); border-radius: 18px; box-shadow: 0 10px 26px -18px rgba(80, 70, 160, .5); }
.fh-sum b { font-size: 26px; color: #6d5bd0; }
.fh-sum span { font-size: 12px; color: var(--muted); text-align: center; }
.fh .fh-ch.ch { background: rgba(255, 255, 255, .85); border: 1px solid rgba(143, 124, 240, .22); border-radius: 20px; box-shadow: 0 10px 26px -18px rgba(80, 70, 160, .5); }
.fh-words { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0 0; }
.fh-words span { padding: 4px 10px; font-size: 13px; background: rgba(255, 255, 255, .9); border: 1px solid rgba(143, 124, 240, .25); border-radius: 99px; }
.fh .ko { font-family: var(--ko); font-weight: 700; }
.fh-weak { list-style: none; margin: 0; padding: 6px 14px; background: rgba(255, 255, 255, .85); border: 1px solid rgba(143, 124, 240, .22); border-radius: 18px; }
.fh-weak li { display: grid; grid-template-columns: auto 1fr auto; gap: 12px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid rgba(143, 124, 240, .14); font-size: 14px; }
.fh-weak li:last-child { border-bottom: 0; }
.fh-weak em { font-style: normal; font-size: 12px; color: var(--muted); }
.fh-item { background: rgba(255, 255, 255, .85); border: 1px solid rgba(143, 124, 240, .22); border-radius: 16px; padding: 10px 14px; }
.fh-item summary { display: grid; grid-template-columns: 1fr 110px auto; gap: 12px; align-items: center; cursor: pointer; font-size: 13px; }
.fh-mini { display: flex; height: 8px; border-radius: 99px; overflow: hidden; background: rgba(143, 124, 240, .12); }
.fh-mini i { display: block; }
.fh-mini .ok { background: #4fb98f; }
.fh-mini .skip { background: #f0b04a; }
.fh-mini .wrong { background: #ee6f9c; }
.fh-grp { margin-top: 6px; }
@media (max-width: 760px) { .study.fh { width: 100vw; min-width: 0; border-radius: 0; } .fh-sum { grid-template-columns: repeat(2, 1fr); } .fh-item summary { grid-template-columns: 1fr; } }
</style>
