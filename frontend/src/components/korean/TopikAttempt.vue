<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import StudyModal from '@/components/StudyModal.vue'
import { askConfirm } from '@/composables/useConfirm'
import { levelName, fmtDur, type Attempt, type ExamInfo, type ExamOpen } from '@/data/korean/topik-exams'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/**
 * Попытка настоящего варианта TOPIK I: слушаю без ограничений и заполняю бланк, потом то же по тексту диалогов, потом чтение; в конце завершаю и вижу результат.
 * Все три прохода необязательны: что не заполнено, то не считается. Черновик живёт в этом браузере, пока попытка не завершена.
 */
const props = defineProps<{ exam: ExamInfo }>()
const emit = defineEmits<{ close: []; saved: [Attempt] }>()
const progress = useProgressStore()
const toast = useToastStore()
const auth = () => ({ Authorization: `Bearer ${progress.bearer}` })

const data = ref<ExamOpen | null>(null)
const failed = ref('')
const step = ref(0)
const blank = (n: number) => Array<number>(n).fill(0)
const answers = ref({ la: blank(30), lt: blank(30), r: blank(40) })
const elapsed = ref(0)
const saving = ref(false)
const result = ref<{ attempt: Attempt; key: [number, number][] } | null>(null)

const STEPS = [
  { id: 'la' as const, title: 'Слушаю', sub: 'Аудирование 1–30 на слух', from: 0, n: 30 },
  { id: 'lt' as const, title: 'Читаю диалоги', sub: 'Те же 1–30 по тексту', from: 0, n: 30 },
  { id: 'r' as const, title: 'Чтение', sub: 'Вопросы 31–70', from: 30, n: 40 },
]
const cur = computed(() => STEPS[step.value]!)
const pages = computed(() => (data.value ? (step.value === 0 ? data.value.pages.listen : step.value === 1 ? data.value.pages.text : data.value.pages.read) : []))
const sheet = computed(() => answers.value[cur.value.id])
const doneIn = (id: 'la' | 'lt' | 'r') => answers.value[id].filter(x => x > 0).length
const draftKey = `topik_draft_${props.exam.id}`

let timer = 0
onMounted(async () => {
  try {
    const raw = JSON.parse(localStorage.getItem(draftKey) ?? 'null') as { answers?: typeof answers.value; elapsed?: number; step?: number } | null
    if (raw?.answers && raw.answers.la?.length === 30 && raw.answers.lt?.length === 30 && raw.answers.r?.length === 40) {
      answers.value = raw.answers
      elapsed.value = raw.elapsed ?? 0
      step.value = Math.min(2, Math.max(0, raw.step ?? 0))
    }
  } catch {
    /* повреждённый черновик: начинаем заново */
  }
  timer = window.setInterval(() => {
    if (!result.value) elapsed.value++
  }, 1000)
  try {
    const res = await fetchT(`/api/topik/exams/${props.exam.id}`, { headers: auth() })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    data.value = (await res.json()) as ExamOpen
  } catch (e) {
    failed.value = errText(e)
  }
})
onBeforeUnmount(() => window.clearInterval(timer))
const saveDraft = () => {
  if (result.value) return
  try {
    localStorage.setItem(draftKey, JSON.stringify({ answers: answers.value, elapsed: elapsed.value, step: step.value }))
  } catch {
    /* хранилище недоступно */
  }
}
watch([answers, step], saveDraft, { deep: true })
watch(step, () => audio.value?.pause())

function pick(i: number, v: number) {
  const a = answers.value[cur.value.id]
  a[i] = a[i] === v ? 0 : v
}

/* ---------- звук ---------- */
const audio = ref<HTMLAudioElement | null>(null)
const playing = ref(false)
const pos = ref(0)
const dur = ref(0)
const rate = ref(1)
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const toggle = () => (audio.value?.paused ? void audio.value.play() : audio.value?.pause())
const skip = (d: number) => {
  if (audio.value) audio.value.currentTime = Math.max(0, Math.min(audio.value.duration || 0, audio.value.currentTime + d))
}
const seek = (e: Event) => {
  if (audio.value) audio.value.currentTime = Number((e.target as HTMLInputElement).value)
}
watch(rate, r => audio.value && (audio.value.playbackRate = r))

/* ---------- завершение ---------- */
async function finish() {
  const left = answers.value.la.filter(x => !x).length + answers.value.r.filter(x => !x).length
  if (left > 0 && !(await askConfirm({ title: 'Завершить попытку?', text: `Не отвечено: аудирование на слух ${30 - doneIn('la')}, чтение ${40 - doneIn('r')}. Что пусто, то не считается.`, ok: 'Завершить', cancel: 'Вернуться' }))) return
  saving.value = true
  try {
    const res = await fetchT('/api/topik/attempts', { method: 'POST', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ exam: props.exam.id, ...answers.value, seconds: elapsed.value }) })
    if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
    result.value = (await res.json()) as { attempt: Attempt; key: [number, number][] }
    localStorage.removeItem(draftKey)
    audio.value?.pause()
    emit('saved', result.value.attempt)
  } catch (e) {
    toast.error(`Попытка не сохранилась: ${errText(e)}. Ответы остались в черновике.`)
  } finally {
    saving.value = false
  }
}
async function leave() {
  if (!result.value && elapsed.value > 5 && (doneIn('la') || doneIn('lt') || doneIn('r')) && !(await askConfirm({ title: 'Выйти из попытки?', text: 'Ответы сохранены в черновике на этом устройстве: можно вернуться и продолжить.', ok: 'Выйти', cancel: 'Остаться' }))) return
  emit('close')
}

/* ---------- результат ---------- */
const total = computed(() => (result.value ? result.value.attempt.sla + result.value.attempt.sr : 0))
const gap = computed(() => (result.value && result.value.attempt.slt > 0 && result.value.attempt.sla > 0 ? result.value.attempt.slt - result.value.attempt.sla : null))
const CIRC = ['', '①', '②', '③', '④']
const review = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    { title: 'Аудирование на слух', mask: r.attempt.ma, ans: r.attempt.la, from: 0 },
    { title: 'Аудирование по тексту', mask: r.attempt.mt, ans: r.attempt.lt, from: 0 },
    { title: 'Чтение', mask: r.attempt.mr, ans: r.attempt.r, from: 30 },
  ].filter(p => p.mask.split('').some(c => c !== '-'))
})
const ring = (v: number) => `${(v / 100) * 138.2} 138.2`
</script>

<template>
  <StudyModal name="ta" :label="`Попытка: ${exam.title}`" width="1560px" @close="leave">
    <header class="ta-head">
      <div>
        <div class="ta-kick">настоящий вариант TOPIK I</div>
        <h2>{{ exam.title }}</h2>
      </div>
      <div v-if="!result" class="ta-clock" title="Время попытки">{{ mmss(elapsed) }}</div>
    </header>

    <p v-if="failed" class="ta-msg" role="alert">Не получилось открыть вариант: {{ failed }}</p>
    <p v-else-if="!data" class="ta-msg">Загружаю…</p>

    <!-- результат -->
    <div v-else-if="result" class="ta-res">
      <div class="ta-rings">
        <div v-for="p in [{ t: 'На слух', v: result.attempt.sla, c: 'a', has: doneIn('la') > 0 || result.attempt.sla > 0 }, { t: 'По тексту', v: result.attempt.slt, c: 'b', has: result.attempt.mt.includes('1') || result.attempt.mt.includes('0') }, { t: 'Чтение', v: result.attempt.sr, c: 'c', has: true }]" :key="p.t" class="ta-ring" :class="p.c">
          <svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="22" class="bg" /><circle v-if="p.has" cx="28" cy="28" r="22" class="fg" :stroke-dasharray="ring(p.v)" /></svg>
          <b>{{ p.has ? p.v : '—' }}</b><small>{{ p.t }} из 100</small>
        </div>
        <div class="ta-total">
          <small>итог: слух + чтение</small>
          <b>{{ total }}<i> / 200</i></b>
          <span>{{ levelName(total) }}</span>
        </div>
      </div>
      <p v-if="gap !== null" class="ta-gap">
        По тексту набрано на <b>{{ Math.abs(gap) }}</b> {{ gap >= 0 ? 'баллов больше' : 'баллов меньше' }}, чем на слух:
        {{ gap >= 15 ? 'слова и грамматика уже знакомы, не хватает привычки к звуку — слушай больше.' : gap >= 0 ? 'разница небольшая, на слух почти как по тексту.' : 'на слух получилось лучше, чем по тексту.' }}
      </p>
      <p class="ta-note">Время: {{ fmtDur(result.attempt.seconds) }}. Попытка записана в историю и в статистику.</p>
      <section v-for="p in review" :key="p.title" class="ta-rev">
        <h3>{{ p.title }}</h3>
        <div class="ta-qs">
          <span v-for="(c, i) in p.mask" :key="i" class="q" :class="c === '1' ? 'ok' : c === '0' ? 'bad' : 'no'" :title="c === '0' ? `ты: ${CIRC[p.ans[i]!]}, верно: ${CIRC[result.key[p.from + i]![0]]}` : ''">
            {{ p.from + i + 1 }}
            <i v-if="c === '0'">{{ CIRC[p.ans[i]!] }}→{{ CIRC[result.key[p.from + i]![0]] }}</i>
          </span>
        </div>
      </section>
      <div class="ta-actions"><button type="button" class="ta-go" @click="emit('close')">Готово</button></div>
    </div>

    <!-- попытка -->
    <div v-else class="ta-main">
      <nav class="ta-steps" aria-label="Проходы">
        <button v-for="(s, i) in STEPS" :key="s.id" type="button" :class="{ on: step === i }" @click="step = i">
          <b>{{ i + 1 }}. {{ s.title }}</b><small>{{ s.sub }} · {{ doneIn(s.id) }}/{{ s.n }}</small>
        </button>
        <button type="button" class="ta-fin" :disabled="saving" @click="finish">{{ saving ? 'Считаю…' : 'Завершить попытку' }}</button>
      </nav>

      <div v-if="step === 0" class="ta-audio">
        <audio ref="audio" :src="data.audio" preload="auto" @play="playing = true" @pause="playing = false" @timeupdate="pos = audio!.currentTime" @loadedmetadata="dur = audio!.duration" @ended="playing = false" />
        <button type="button" class="pl" :aria-label="playing ? 'Пауза' : 'Играть'" @click="toggle">{{ playing ? '❚❚' : '▶' }}</button>
        <button type="button" class="sk" @click="skip(-10)">−10 с</button>
        <button type="button" class="sk" @click="skip(10)">+10 с</button>
        <input type="range" min="0" :max="dur || data.audioSeconds" step="1" :value="pos" aria-label="Перемотка" @input="seek" />
        <span class="tm">{{ mmss(pos) }} / {{ mmss(dur || data.audioSeconds) }}</span>
        <span class="rt"><button v-for="r in [0.75, 1, 1.25]" :key="r" type="button" :class="{ on: rate === r }" @click="rate = r">×{{ r }}</button></span>
        <small class="hint">Слушай сколько угодно раз и с любого места.</small>
      </div>

      <div class="ta-cols">
        <div class="ta-pages">
          <img v-for="(p, i) in pages" :key="p" :src="p" :alt="`Страница ${i + 1}`" loading="lazy" decoding="async" />
        </div>
        <aside class="ta-sheet" aria-label="Бланк ответов">
          <h3>Бланк · {{ cur.sub }}</h3>
          <p class="cnt">Отвечено {{ doneIn(cur.id) }} из {{ cur.n }}</p>
          <ol>
            <li v-for="(a, i) in sheet" :key="i" :class="{ done: a > 0 }">
              <span class="n">{{ cur.from + i + 1 }}</span>
              <button v-for="v in 4" :key="v" type="button" :class="{ on: a === v }" :aria-label="`Вопрос ${cur.from + i + 1}, ответ ${v}`" :aria-pressed="a === v" @click="pick(i, v)">{{ CIRC[v] }}</button>
            </li>
          </ol>
          <button v-if="step < 2" type="button" class="ta-next" @click="step++">Дальше: {{ STEPS[step + 1]!.title }} →</button>
          <button v-else type="button" class="ta-next fin" :disabled="saving" @click="finish">Завершить попытку</button>
        </aside>
      </div>
    </div>
  </StudyModal>
</template>

<style>
.ta-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 38px 12px 0; }
.ta-kick { font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--muted); }
.ta .ta-box h2 { margin: 2px 0 0; font-size: 24px; color: var(--ink); }
.ta-clock { padding: 6px 16px; border-radius: 999px; background: #fff; border: 1px solid rgba(143, 124, 240, .25); font-variant-numeric: tabular-nums; font-weight: 700; color: var(--pink); }
.ta-msg { margin: 20px 4px; color: var(--muted); }
.ta-steps { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.study .ta-steps button { display: flex; flex-direction: column; align-items: flex-start; padding: 8px 16px; border: 1px solid rgba(143, 124, 240, .22); border-radius: 18px; background: rgba(255, 255, 255, .7); color: var(--ink); text-align: left; cursor: pointer; }
.study .ta-steps button small { color: var(--muted); font-size: 11.5px; }
.study .ta-steps button.on { background: #fff; border-color: var(--pink); box-shadow: 0 6px 18px -10px rgba(214, 77, 169, .6); }
.study .ta-steps .ta-fin { margin-left: auto; justify-content: center; background: var(--pink); color: #fff; font-weight: 700; border-color: transparent; }
.ta-fin:disabled, .ta-next:disabled { opacity: .6; cursor: default; }
.ta-audio { position: sticky; top: -10px; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; padding: 10px 14px; border-radius: 20px; background: rgba(255, 255, 255, .95); border: 1px solid rgba(143, 124, 240, .25); box-shadow: 0 10px 24px -16px rgba(80, 70, 160, .5); }
.ta-audio .pl { width: 44px; height: 44px; border: 0; border-radius: 50%; background: var(--pink); color: #fff; font-size: 15px; cursor: pointer; }
.ta-audio .sk, .ta-audio .rt button { padding: 5px 11px; border: 1px solid rgba(143, 124, 240, .25); border-radius: 99px; background: #fff; color: var(--ink); font: inherit; font-size: 12.5px; cursor: pointer; }
.ta-audio .rt { display: flex; gap: 4px; }
.ta-audio .rt .on { background: #f1e9ff; border-color: #8f7cf0; }
.ta-audio input[type=range] { flex: 1 1 200px; min-width: 120px; accent-color: #d64da9; }
.ta-audio .tm { font-variant-numeric: tabular-nums; font-size: 13px; color: var(--muted); }
.ta-audio .hint { flex-basis: 100%; color: var(--muted); font-size: 12px; }
.ta-cols { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 18px; align-items: start; }
.ta-pages { display: flex; flex-direction: column; gap: 12px; }
.ta-pages img { width: 100%; max-width: 860px; margin: 0 auto; height: auto; border-radius: 12px; border: 1px solid rgba(143, 124, 240, .2); background: #fff; }
.ta-sheet { position: sticky; top: 8px; max-height: calc(100vh - 120px); overflow-y: auto; padding: 14px; border-radius: 20px; background: rgba(255, 255, 255, .85); border: 1px solid rgba(143, 124, 240, .22); }
.ta-sheet h3 { margin: 0; font-size: 16px; color: var(--ink); }
.ta-sheet .cnt { margin: 2px 0 8px; font-size: 12.5px; color: var(--muted); }
.ta-sheet ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.ta-sheet li { display: flex; align-items: center; gap: 6px; padding: 3px 4px; border-radius: 12px; }
.ta-sheet li.done { background: #f6f1ff; }
.ta-sheet .n { width: 26px; font-weight: 700; font-size: 13px; color: var(--muted); text-align: right; }
.study .ta-sheet li button { flex: 1; height: 30px; border: 1px solid rgba(143, 124, 240, .3); border-radius: 99px; background: #fff; color: var(--ink); font-size: 15px; cursor: pointer; }
.study .ta-sheet li button.on { background: var(--pink); border-color: var(--pink); color: #fff; }
.study .ta-next { width: 100%; margin-top: 12px; padding: 10px; border: 0; border-radius: 99px; background: #8f7cf0; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.study .ta-next.fin { background: var(--pink); }
.ta-rings { display: flex; flex-wrap: wrap; align-items: center; gap: 22px; margin: 6px 0 12px; }
.ta-ring { position: relative; width: 120px; text-align: center; }
.ta-ring svg { width: 120px; height: 120px; transform: rotate(-90deg); }
.ta-ring circle { fill: none; stroke-width: 6; }
.ta-ring .bg { stroke: rgba(143, 124, 240, .15); }
.ta-ring .fg { stroke-linecap: round; transition: stroke-dasharray 1s; }
.ta-ring.a .fg { stroke: #1f93cf; } .ta-ring.b .fg { stroke: #7a63e8; } .ta-ring.c .fg { stroke: #d64da9; }
.ta-ring b { position: absolute; top: 38px; left: 0; right: 0; font-size: 26px; color: var(--ink); }
.ta-ring small { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }
.ta-total { padding: 14px 22px; border-radius: 22px; background: linear-gradient(135deg, #ffe9f5, #e6f1ff); }
.ta-total small { display: block; font-size: 12px; color: var(--muted); }
.ta-total b { font-size: 40px; line-height: 1.1; color: var(--pink); }
.ta-total b i { font-size: 16px; font-style: normal; color: var(--muted); }
.ta-total span { display: block; font-weight: 600; color: var(--ink); }
.ta-gap { margin: 8px 0; padding: 10px 14px; border-radius: 16px; background: rgba(143, 124, 240, .1); font-size: 14px; }
.ta-note { margin: 4px 0 12px; font-size: 13px; color: var(--muted); }
.ta-rev h3 { margin: 12px 0 6px; font-size: 15px; }
.ta-qs { display: flex; flex-wrap: wrap; gap: 6px; }
.ta-qs .q { padding: 5px 9px; border-radius: 12px; font-size: 13px; font-weight: 700; border: 1px solid transparent; }
.ta-qs .q i { margin-left: 4px; font-style: normal; font-weight: 500; font-size: 12px; }
.ta-qs .ok { background: #dff5e7; color: #2c7a4b; } .ta-qs .bad { background: #ffe0ee; color: #c23b86; } .ta-qs .no { background: #f0eff6; color: var(--muted); }
.ta-actions { margin-top: 16px; text-align: center; }
.study .ta-go { padding: 12px 36px; border: 0; border-radius: 99px; background: var(--pink); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
@media (max-width: 900px) { .ta-cols { grid-template-columns: 1fr; } .ta-sheet { position: static; max-height: none; } }
</style>
