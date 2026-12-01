<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import TopikAttempt from '@/components/korean/TopikAttempt.vue'
import TopikStatsModal from '@/components/korean/TopikStatsModal.vue'
import { fmtDur, runTotal, toRuns, variantStats, type Attempt, type ExamInfo, type ManualMock, type Run } from '@/data/korean/topik-exams'
import { levelOf } from '@/data/korean/topik'
import { askConfirm } from '@/composables/useConfirm'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/**
 * «Настоящие экзамены» во вкладке «Пробник TOPIK I»: пять вариантов прошлых сессий, попытка со звуком и текстом, история, статистика, запись прошлой попытки вручную.
 * Попытки хранит сервер (`/api/topik/attempts`), вручную записанные пробники лежат в общих `mocks` (их хранит и сохраняет родитель).
 */
const props = defineProps<{ mocks: ManualMock[]; attempts: Attempt[] }>()
const emit = defineEmits<{ attempt: [a: Attempt]; 'attempt-removed': [id: string]; 'add-mock': [m: ManualMock]; 'remove-mock': [at: number] }>()
const progress = useProgressStore()
const toast = useToastStore()

const exams = ref<ExamInfo[]>([])
const loaded = ref(false)
const failed = ref('')
const running = ref<ExamInfo | null>(null)
const stats = ref(false)
const drafts = ref<Record<string, boolean>>({})

onMounted(async () => {
  try {
    const res = await fetchT('/api/topik/exams', { headers: { Authorization: `Bearer ${progress.bearer}` } })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    exams.value = ((await res.json()) as { exams: ExamInfo[] }).exams
    drafts.value = Object.fromEntries(exams.value.map(e => [e.id, !!localStorage.getItem(`topik_draft_${e.id}`)]))
  } catch (e) {
    failed.value = errText(e)
  } finally {
    loaded.value = true
  }
})

const runs = computed<Run[]>(() => toRuns(props.attempts, props.mocks))
const stat = (id: string) => variantStats(runs.value, id)
const title = (id: string | null) => (id ? (exams.value.find(e => e.id === id)?.title ?? `${id}-я сессия`) : 'другой вариант')
const when = (t: number) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const lvl = (s: number) => (levelOf(s) ? `${levelOf(s)}-й уровень` : 'ниже 1-го')
const recent = computed(() => [...runs.value].reverse().slice(0, 6))

function saved(a: Attempt) {
  emit('attempt', a)
  const id = a.exam
  drafts.value = { ...drafts.value, [id]: false }
}
async function removeRun(r: Run) {
  if (!(await askConfirm({ title: 'Удалить запись?', text: 'Попытка пропадёт из истории, статистики и прогноза.', ok: 'Удалить', danger: true }))) return
  if (r.src === 'manual') return emit('remove-mock', Number(r.key.slice(1)))
  try {
    const res = await fetchT(`/api/topik/attempts/${r.key}`, { method: 'DELETE', headers: { Authorization: `Bearer ${progress.bearer}` } })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    emit('attempt-removed', r.key)
  } catch (e) {
    toast.error(`Не удалилось: ${errText(e)}`)
  }
}

/* ---------- прошлая попытка вручную ---------- */
const today = () => new Date().toISOString().slice(0, 10)
const form = ref<{ v: string; date: string; l: number | null; r: number | null }>({ v: '', date: today(), l: null, r: null })
const okScore = (v: number | null) => v !== null && Number.isFinite(v) && v >= 0 && v <= 100
const canAdd = computed(() => okScore(form.value.l) && okScore(form.value.r) && form.value.date.length === 10 && new Date(form.value.date).getTime() <= Date.now() + 86_400_000)
function addManual() {
  if (!canAdd.value) return
  const at = new Date(`${form.value.date}T12:00:00`).getTime()
  const m: ManualMock = { at, l: Math.round(form.value.l!), r: Math.round(form.value.r!), src: 'real', n: 0 }
  if (form.value.v) m.v = form.value.v
  emit('add-mock', m)
  form.value = { v: '', date: today(), l: null, r: null }
}
</script>

<template>
  <section class="card tx">
    <div class="tx-top">
      <div>
        <h2>Настоящие экзамены TOPIK I</h2>
        <p class="tx-lead">Пять вариантов прошлых сессий с настоящими баллами. Сначала слушаешь запись сколько хочешь и заполняешь бланк, потом тот же вариант по тексту диалогов, потом чтение. В конце завершаешь попытку и видишь результат; всё идёт в историю и в прогноз выше.</p>
      </div>
      <button v-if="runs.length" type="button" class="tx-stat" @click="stats = true">Статистика и графики</button>
    </div>

    <p v-if="failed" class="note" role="alert">Не получилось загрузить варианты: {{ failed }}</p>
    <p v-else-if="loaded && !exams.length" class="note">Файлов вариантов на этом сервере нет: их кладут в папку <code>topik-exams</code> данных (вне git, <code>docs/data.md</code>).</p>
    <div v-else class="tx-grid">
      <article v-for="e in exams" :key="e.id" class="tx-card" :class="{ hasbest: stat(e.id).best !== null }">
        <header><b>{{ e.title }}</b><small>{{ Math.round(e.audioSeconds / 60) }} мин звука</small></header>
        <div v-if="stat(e.id).runs" class="tx-nums">
          <div><b>{{ stat(e.id).best ?? '—' }}</b><small>лучший из 200</small></div>
          <div><b>{{ stat(e.id).last ?? '—' }}</b><small>последний</small></div>
          <div><b>{{ stat(e.id).runs }}</b><small>попыток</small></div>
        </div>
        <p v-else class="tx-none">Ещё не проходил{{ '' }}</p>
        <p v-if="stat(e.id).gap !== null" class="tx-gap">текст − слух: <b>{{ stat(e.id).gap! > 0 ? '+' : '' }}{{ stat(e.id).gap }}</b></p>
        <p v-if="e.pointsEstimated" class="tx-warn">Баллы за вопросы этого варианта посчитаны по типовой схеме: в файле их нет.</p>
        <button type="button" class="tx-go" @click="running = e">{{ drafts[e.id] ? 'Продолжить попытку' : stat(e.id).runs ? 'Пройти ещё раз' : 'Начать' }}</button>
      </article>
    </div>

    <div v-if="recent.length" class="tx-hist">
      <h3>История</h3>
      <ul>
        <li v-for="r in recent" :key="r.key">
          <span class="d">{{ when(r.at) }}</span>
          <span class="v">{{ title(r.exam) }}</span>
          <span class="s">слух <b>{{ r.l ?? '—' }}</b><template v-if="r.lt !== null"> · текст <b>{{ r.lt }}</b></template> · чтение <b>{{ r.r }}</b></span>
          <span class="t"><b>{{ r.l !== null ? runTotal(r) : '—' }}</b> / 200<small v-if="r.l !== null"> · {{ lvl(runTotal(r)) }}</small></span>
          <small v-if="r.seconds" class="m">{{ fmtDur(r.seconds) }}</small>
          <small v-if="r.src === 'manual'" class="m">записано вручную</small>
        </li>
      </ul>
    </div>

    <form class="tx-form" @submit.prevent="addManual">
      <h3>Записать прошлую попытку</h3>
      <p class="note">Если вариант проходил раньше, не на сайте (бумага или другой сайт): впиши баллы блоков (0–100), и попытка попадёт в историю и в прогноз.</p>
      <div class="row">
        <label>Вариант
          <select v-model="form.v">
            <option value="">другой / не знаю</option>
            <option v-for="e in exams" :key="e.id" :value="e.id">{{ e.title }}</option>
          </select>
        </label>
        <label>Дата <input v-model="form.date" type="date" :max="today()" /></label>
        <label>Аудирование <input v-model.number="form.l" type="number" min="0" max="100" inputmode="numeric" /></label>
        <label>Чтение <input v-model.number="form.r" type="number" min="0" max="100" inputmode="numeric" /></label>
        <button type="submit" :disabled="!canAdd">Записать</button>
      </div>
    </form>

    <TopikAttempt v-if="running" :key="running.id" :exam="running" @close="running = null" @saved="saved" />
    <TopikStatsModal v-if="stats" :runs="runs" :attempts="attempts" :exams="exams" @close="stats = false" @remove="removeRun" />
  </section>
</template>

<style scoped>
.tx-top { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 12px; }
.tx-lead { margin: 4px 0 12px; max-width: 760px; font-size: 14px; line-height: 1.55; color: var(--muted); }
.tx-stat { padding: 10px 22px; border: 0; border-radius: 99px; background: linear-gradient(135deg, #8f7cf0, #d64da9); color: #fff; font: inherit; font-weight: 700; cursor: pointer; box-shadow: 0 10px 22px -12px rgba(143, 124, 240, .9); }
.tx-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; margin: 8px 0 16px; }
.tx-card { display: flex; flex-direction: column; gap: 8px; padding: 14px 16px; border-radius: 22px; border: 1px solid var(--line); background: linear-gradient(160deg, #fff, #fdf3fb); }
.tx-card.hasbest { background: linear-gradient(160deg, #fff, #f1ecff); }
.tx-card header { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.tx-card header b { font-size: 17px; }
.tx-card header small { color: var(--muted); font-size: 12px; }
.tx-nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.tx-nums b { display: block; font-size: 24px; line-height: 1.1; color: var(--pink, #d64da9); }
.tx-nums small { color: var(--muted); font-size: 11px; }
.tx-none, .tx-gap { margin: 0; font-size: 13px; color: var(--muted); }
.tx-warn { margin: 0; font-size: 11.5px; color: #b8741d; }
.tx-go { margin-top: auto; padding: 10px; border: 0; border-radius: 99px; background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.tx-hist h3, .tx-form h3 { margin: 14px 0 6px; font-size: 15px; }
.tx-hist ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.tx-hist li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px; padding: 8px 14px; border-radius: 16px; background: rgba(143, 124, 240, .07); font-size: 13.5px; }
.tx-hist .d { color: var(--muted); min-width: 118px; }
.tx-hist .v { font-weight: 700; min-width: 90px; }
.tx-hist .t { margin-left: auto; }
.tx-hist .t small, .tx-hist .m { color: var(--muted); }
.tx-form .row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-top: 8px; }
.tx-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--muted); }
.tx-form input, .tx-form select { padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: inherit; font: inherit; }
.tx-form input[type=number] { width: 110px; }
.tx-form button { padding: 10px 24px; border: 0; border-radius: 99px; background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.tx-form button:disabled { opacity: .5; cursor: default; }
@media (max-width: 640px) { .tx-hist .t { margin-left: 0; } }
</style>
