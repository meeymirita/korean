<script setup lang="ts">
/**
 * Праздничный марафон 30 декабря — 9 января: все слова и вся пройденная грамматика на 11 дней.
 * Дела дня идут по часам; у каждого есть материал прямо на странице (слова с примерами, карточки тем, предложения) и готовые тренажёры платформы
 * (карточки «Повторения», «Найди пару», «Напиши перевод»), которые пишут в твой настоящий прогресс. Проверку письменных заданий делает Claude.
 * План строится в data/calendarMarathon.ts, состояние (галочки, ответы, вердикты) хранит useCalendarDemo.
 */
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import MarathonBuild from '@/components/calendar-demo/MarathonBuild.vue'
import MarathonCards from '@/components/calendar-demo/MarathonCards.vue'
import MarathonTools from '@/components/calendar-demo/MarathonTools.vue'
import type { useCalendarDemo } from '@/composables/useCalendarDemo'
import {
  MARATHON_DAYS, claudePrompt, coreDone, coreTotal, setWords, taskDone, topicInfo,
  type MarathonDay, type MarathonTask, type SetId, type Tool,
} from '@/data/calendarMarathon'
import { WD, parseKey } from '@/data/calendarDemo'
import { TRANSLATIONS } from '@/data/korean/translations'
import type { TWord } from '@/data/korean/trainer'
import type { Word } from '@/data/korean/words'
import { errText } from '@/lib/http'
import { seededRandom } from '@/lib/seeded'
import { KNOWN_STREAK, useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'
import { useTranslationSetsStore } from '@/stores/translationSets'

const props = defineProps<{ cal: ReturnType<typeof useCalendarDemo>; day: string; today: string }>()
const emit = defineEmits<{ pick: [day: string] }>()

const progress = useProgressStore()
const toast = useToastStore()
const trs = useTranslationSetsStore()

const plan = computed(() => props.cal.marathon.value)
const m = computed<MarathonDay>(() => props.cal.marathonByDay.value.get(props.day) ?? plan.value[0]!)
const state = props.cal.state
const doneIds = computed(() => state.value.marathon[m.value.day] ?? [])
const hideT = ref(false)
const showWhy = ref(false)
const showStat = ref(false)
const allWorst = ref(false)

const fmt = (k: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ru-RU', o).format(parseKey(k))
const hours = (min: number) => `${String(Math.round(min / 6) / 10).replace('.', ',')} ч`
const wdOf = (k: string) => WD[(parseKey(k).getDay() + 6) % 7]!

/* ---------- слова и прогресс ---------- */
type WStatus = 'known' | 'learning' | 'fresh'
function statusOf(w: Word): WStatus {
  const s = progress.data.words[w.k]
  if (props.cal.isKnown(w)) return 'known'
  return s && s.ok + s.bad > 0 ? 'learning' : 'fresh'
}
const count = (list: Word[], s: WStatus) => list.filter(w => statusOf(w) === s).length
const dayWords = computed(() => m.value.words)
const allMarathonKnown = computed(() => plan.value.reduce((n, d) => n + d.words.filter(w => props.cal.isKnown(w)).length, 0))
const allMarathonWords = computed(() => plan.value.reduce((n, d) => n + d.words.length, 0))
const exampleRu = (s: string) => TRANSLATIONS[s] ?? ''

/** Слабые слова: марафонские слова до этого дня включительно, на которые отвечали с ошибками или ещё не выучили; с ошибками первыми. */
function weakWords(d: MarathonDay): Word[] {
  const pool = plan.value.filter(x => x.no <= d.no).flatMap(x => x.words)
  const withStat = pool.filter(w => !props.cal.isKnown(w) && (progress.data.words[w.k]?.ok ?? 0) + (progress.data.words[w.k]?.bad ?? 0) > 0)
  const rest = pool.filter(w => !props.cal.isKnown(w) && !withStat.includes(w))
  withStat.sort((a, b) => (progress.data.words[b.k]?.bad ?? 0) - (progress.data.words[a.k]?.bad ?? 0))
  return [...withStat, ...rest].slice(0, 40)
}
const wordsFor = (d: MarathonDay, id: SetId): Word[] => (id === 'weak' ? weakWords(d) : setWords(plan.value, d, id))

/* ---------- открытые окна тренажёров ---------- */
type Modal = { taskId: string } & ({ kind: 'build'; title: string; sentences: { ko: string; ru: string }[] } | { kind: 'cards'; title: string; words: Word[]; rev?: boolean } | { kind: 'match' | 'type'; title: string; words: TWord[]; dir?: 'ko-ru' | 'ru-ko' })
const modal = ref<Modal | null>(null)
const busy = ref(false)

const toTWords = (sentences: { ko: string; ru: string }[]): TWord[] =>
  sentences.map((s, i) => ({ n: 13000 + i, k: s.ko, r: '', t: s.ru, s: '', ft: '', fr: '', fs: '', c: [], label: s.ru }))

function run(tool: Tool, d: MarathonDay, task: MarathonTask) {
  if (tool.t === 'link') return
  if (tool.t === 'tset') return void takeSet(d, task)
  if (tool.t === 'sentences') {
    const title = `Перевод на корейский · день ${d.no}`
    modal.value = tool.mode === 'build' ? { kind: 'build', title, sentences: d.sentences, taskId: task.id } : { kind: 'type', title, words: toTWords(d.sentences), dir: 'ru-ko', taskId: task.id }
    return
  }
  const words = wordsFor(d, tool.set)
  if (!words.length) return void toast.info('Для этого набора пока нет слов')
  if (tool.t === 'cards') modal.value = { kind: 'cards', title: `${task.title.split(':')[0]} · ${tool.label}`, words, rev: tool.rev, taskId: task.id }
  else if (tool.t === 'match') modal.value = { kind: 'match', title: `${task.title.split(':')[0]} · найди пару`, words, taskId: task.id }
  else modal.value = { kind: 'type', title: tool.label, words, dir: tool.dir, taskId: task.id }
}
/** Подписи для итогов: слово → перевод, предложение → русский текст. */
const LABEL = computed(() => {
  const m = new Map<string, string>()
  for (const d of plan.value) {
    for (const w of d.words) m.set(w.k, w.t)
    for (const x of d.sentences) m.set(x.ko, x.ru)
  }
  return m
})
type Res = { k: string; t: string }
/** Итог тренажёров дела (карточки, «Найди пару», перевод на корейский): что верно с первого раза и где ошибки. Хранится в деле и переживает обновление. */
function taskRes(t: MarathonTask, d: MarathonDay) {
  if (!t.tools?.some(x => x.t === 'cards' || x.t === 'match' || x.t === 'sentences')) return null
  const res = props.cal.workOf(t.id).res
  if (!res) return null
  const ok: Res[] = []
  const bad: Res[] = []
  for (const [k, v] of Object.entries(res)) (v ? ok : bad).push({ k, t: LABEL.value.get(k) ?? '' })
  if (!ok.length && !bad.length) return null
  const sent = t.tools.some(x => x.t === 'sentences')
  return { ok, bad, left: sent ? Math.max(0, d.sentences.length - ok.length - bad.length) : 0 }
}
function onResult(taskId: string, list: [string, boolean][]) {
  if (!taskId) return
  props.cal.setWork(taskId, { res: { ...props.cal.workOf(taskId).res, ...Object.fromEntries(list) } })
}
/** Общая статистика дня и марафона по всем делам: ответов верно и с ошибкой, слова и предложения с ошибками. */
function statOf(days: MarathonDay[]) {
  let ok = 0
  let bad = 0
  const wrong = new Map<string, string>()
  for (const d of days) {
    for (const t of d.tasks) {
      for (const [k, v] of Object.entries(props.cal.workOf(t.id).res ?? {})) {
        if (v) ok++
        else {
          bad++
          wrong.set(k, LABEL.value.get(k) ?? '')
        }
      }
    }
  }
  const n = ok + bad
  return { ok, bad, pct: n ? Math.round((ok / n) * 100) : 0, wrong: [...wrong] }
}
/** Итоговая статистика марафона: по дням и общие слова с ошибками (сколько дел, где слово ответили неверно). */
const finalStat = computed(() => {
  const rows = plan.value.map(d => {
    const s = statOf([d])
    return { d, ...s, core: coreDone(state.value.marathon, d), coreAll: coreTotal(d), done: taskDone(state.value.marathon, d), all: d.tasks.length }
  })
  const count = new Map<string, { t: string; n: number }>()
  for (const d of plan.value) {
    for (const t of d.tasks) {
      for (const [k, v] of Object.entries(props.cal.workOf(t.id).res ?? {})) {
        if (v) continue
        const c = count.get(k) ?? { t: LABEL.value.get(k) ?? '', n: 0 }
        c.n++
        count.set(k, c)
      }
    }
  }
  const worst = [...count].map(([k, c]) => ({ k, ...c })).sort((a, b) => b.n - a.n)
  return { rows, worst, tasksDone: rows.reduce((n, r) => n + r.done, 0), tasksAll: rows.reduce((n, r) => n + r.all, 0) }
})
const dayStat = computed(() => statOf([m.value]))
const allStat = computed(() => statOf(plan.value))
const toolCount = (tool: Tool, d: MarathonDay) => (tool.t === 'cards' || tool.t === 'match' || tool.t === 'type' ? wordsFor(d, tool.set).length : 0)

/** Набор «Перевод по грамматикам» на темы дня: берём свободные предложения пула и создаём настоящий набор для проверки у Claude. */
async function takeSet(d: MarathonDay, task: MarathonTask) {
  if (busy.value) return
  busy.value = true
  try {
    const rnd = seededRandom(`mar:tset:${d.day}`)
    const ids: string[] = []
    const g: Record<string, string> = {}
    for (const t of d.topics) {
      const items = [...(await trs.sentences(t.id, 1)), ...(await trs.sentences(t.id, 2))].filter(x => !x.taken)
      const sorted = items.map(x => ({ x, r: rnd() })).sort((a, b) => a.r - b.r).map(y => y.x)
      for (const it of sorted.slice(0, 3)) {
        ids.push(it.id)
        g[it.id] = t.id
      }
    }
    if (ids.length < 12) {
      for (const it of await trs.random(12 - ids.length)) {
        if (!ids.includes(it.id)) {
          ids.push(it.id)
          g[it.id] = it.g
        }
      }
    }
    if (!ids.length) throw new Error('в пуле нет свободных предложений')
    const set = await trs.create(ids.slice(0, 15), g)
    props.cal.setWork(task.id, { setId: set.id })
    toast.ok(`Набор взят: ${ids.length} предложений`)
  } catch (e) {
    toast.error(`Не получилось взять набор: ${errText(e)}`)
  } finally {
    busy.value = false
  }
}

/* ---------- дела дня ---------- */
const current = computed(() => m.value.tasks.find(t => !doneIds.value.includes(t.id))?.id ?? '')
/** «Сейчас» только в сегодняшнем дне: в другие дни первое невыполненное дело просто открыто, без пометки. */
const isNow = (t: MarathonTask) => t.id === current.value && m.value.day === props.today
const opened = ref<Record<string, boolean>>({})
const isOpen = (id: string) => opened.value[id] ?? id === current.value
const toggle = (id: string) => (opened.value[id] = !isOpen(id))
const topicCards = (t: MarathonTask) => (t.show?.t === 'topics' ? m.value.topics.slice(t.show.from, t.show.to).map(topicInfo) : [])
const shownBatch = (t: MarathonTask) => (t.show?.t === 'batch' ? m.value.batches[t.show.i] ?? [] : [])
const shownSentences = (t: MarathonTask) => (t.show?.t === 'sentences' ? m.value.sentences.slice(0, t.show.n) : [])
const hasMaterial = (t: MarathonTask) => !!t.show || !!t.assign
const isDone = (t: MarathonTask) => doneIds.value.includes(t.id)

const manualCopy = ref<{ id: string; text: string } | null>(null)
async function copyForClaude(t: MarathonTask) {
  const text = claudePrompt(m.value, t)
  manualCopy.value = null
  try {
    await navigator.clipboard.writeText(text)
    toast.ok('Скопировано: вставь в десктопное приложение Claude')
  } catch {
    manualCopy.value = { id: t.id, text }
    toast.info('Буфер недоступен: выдели текст ниже и скопируй сам')
  }
}
const pct = (d: MarathonDay) => Math.round((coreDone(state.value.marathon, d) / Math.max(1, coreTotal(d))) * 100)


const SOURCES = [
  { t: 'Carpenter и др. (2022): разнесённые повторы и вспоминание', u: 'https://www.nature.com/articles/s44159-022-00089-1' },
  { t: 'Вспоминание с интервалами лучше повторного чтения (обзор)', u: 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8084525/' },
  { t: 'Система Лейтнера: ящики 1–3–7 дней', u: 'https://en.wikipedia.org/wiki/Leitner_system' },
  { t: 'Сколько слов в день реально усваивается', u: 'https://penguen.io/en/blog/how-many-words-a-day-should-i-learn' },
  { t: 'Постоянство важнее длинных сессий', u: 'https://www.pimsleur.com/blog/how-to-build-a-language-learning-routine-that-gets-results' },
]
</script>

<template>
  <div class="mb">
    <section class="top">
      <div>
        <h2>Праздничный марафон: 30 декабря — 9 января</h2>
        <p>
          Все слова платформы ({{ allMarathonWords }}) и вся пройденная грамматика вкладки «1A + Мои карточки» ({{ plan.reduce((n, d) => n + d.topics.length, 0) }} темы) поровну на {{ MARATHON_DAYS }} дней.
          Выучено слов: <b>{{ allMarathonKnown }}</b> из {{ allMarathonWords }}. Дел сделано: <b>{{ cal.marathonDone.value }}</b> из {{ cal.marathonTotal.value }}.
        </p>
      </div>
      <div class="acts">
        <button type="button" class="hot" @click="showStat = !showStat">{{ showStat ? 'Скрыть итоговую статистику' : 'Итоговая статистика' }}</button>
        <button type="button" @click="showWhy = !showWhy">{{ showWhy ? 'Скрыть' : 'Почему план такой' }}</button>
      </div>
      <div v-if="showStat" class="fs">
        <div class="tiles">
          <div><b>{{ allStat.ok + allStat.bad }}</b><span>ответов в тренажёрах</span></div>
          <div><b class="g">{{ allStat.ok }}</b><span>верно с первого раза</span></div>
          <div><b class="r">{{ allStat.bad }}</b><span>ошибок</span></div>
          <div><b>{{ allStat.ok + allStat.bad ? allStat.pct + '%' : '–' }}</b><span>точность</span></div>
          <div><b>{{ finalStat.tasksDone }}<small> / {{ finalStat.tasksAll }}</small></b><span>дел отмечено</span></div>
          <div><b>{{ allMarathonKnown }}<small> / {{ allMarathonWords }}</small></b><span>слов выучено</span></div>
        </div>
        <div class="ftw"><table class="ft">
          <thead><tr><th>День</th><th>Минимум</th><th>Все дела</th><th>Верно</th><th>Ошибки</th><th>Точность</th></tr></thead>
          <tbody>
            <tr v-for="r in finalStat.rows" :key="r.d.day" :class="{ sel: r.d.day === m.day }" @click="emit('pick', r.d.day)">
              <td><b>{{ r.d.no }}</b> · {{ fmt(r.d.day, { day: 'numeric', month: 'short' }) }}</td>
              <td>{{ r.core }} / {{ r.coreAll }}</td>
              <td>{{ r.done }} / {{ r.all }}</td>
              <td class="g">{{ r.ok }}</td>
              <td class="r">{{ r.bad }}</td>
              <td>
                <template v-if="r.ok + r.bad"><span class="pb"><i :style="{ width: r.pct + '%' }" /></span> {{ r.pct }}%</template>
                <template v-else>–</template>
              </td>
            </tr>
          </tbody>
        </table></div>
        <div v-if="finalStat.worst.length" class="wr2">
          <b>Где чаще всего ошибка (всего {{ finalStat.worst.length }}, сверху самые частые):</b>
          <p><span v-for="w in allWorst ? finalStat.worst : finalStat.worst.slice(0, 60)" :key="w.k"><span class="ko">{{ w.k }}</span> <small>{{ w.t }}<template v-if="w.n > 1"> · ×{{ w.n }}</template></small></span></p>
          <button v-if="finalStat.worst.length > 60" type="button" class="fold" @click="allWorst = !allWorst">{{ allWorst ? 'Свернуть' : `Показать все ${finalStat.worst.length}` }}</button>
        </div>
        <p v-else class="mut">Ответов пока нет. Пройди карточки, «Найди пару» или перевод на корейский.</p>
      </div>
      <div v-if="showWhy" class="why">
        <ul>
          <li><b>Сначала вспомни, потом смотри.</b> Каждый блок слов заканчивается карточками. Проверка себя запоминает лучше, чем перечитывание.</li>
          <li><b>Повтор 1–3–7.</b> Вчерашние слова возвращаются утром, слова трёх и семи дней назад вечером. Это те же ступени, что в расписании платформы.</li>
          <li><b>Слова в предложениях.</b> У каждого слова есть пример, каждый день по 14 предложений с этими словами.</li>
          <li><b>Вывод наружу с проверкой.</b> Переводы грамматики и контрольные проверяет Claude, ошибки возвращаются на повтор. Чтение и диалоги идут в тренажёрах платформы с выбором ответа. Писать слова по буквам не нужно.</li>
          <li><b>Короткие блоки и перерыв.</b> Три блока слов по 33, грамматика двумя заходами между ними, час без экрана.</li>
          <li>
            <b>Честно про нагрузку.</b> Около 100 слов в день больше, чем советуют источники (обычно 5–20 новых). Здесь слова уже знакомы по курсу, поэтому ставка на вспоминание и
            возврат. Дела с отметкой «минимум» главные, остальное по силам. Пропущен день: не догоняй всё сразу, просто продолжай со следующего.
          </li>
        </ul>
        <p class="src">
          Источники:
          <template v-for="(s, i) in SOURCES" :key="s.u"><a :href="s.u" target="_blank" rel="noopener noreferrer">{{ s.t }}</a><template v-if="i < SOURCES.length - 1"> · </template></template>
        </p>
      </div>
    </section>

    <nav class="strip" aria-label="Дни марафона">
      <button v-for="d in plan" :key="d.day" type="button" :class="[d.type, { sel: d.day === m.day, today: d.day === today }]" :style="{ '--p': pct(d) + '%' }" @click="emit('pick', d.day)">
        <span class="no">{{ d.no }}</span>
        <b>{{ wdOf(d.day) }} {{ parseKey(d.day).getDate() }}</b>
        <small>{{ d.type === 'check' ? 'контроль' : d.type === 'final' ? 'финал' : d.type === 'light' ? 'лёгкий' : pct(d) + '%' }}</small>
        <i />
      </button>
    </nav>

    <section class="head">
      <div>
        <h3>День {{ m.no }} · {{ fmt(m.day, { weekday: 'long', day: 'numeric', month: 'long' }) }}</h3>
        <p class="sub">{{ m.title }}. Слова №{{ m.range[0] }}–{{ m.range[1] }}, {{ m.topics.length }} темы грамматики.</p>
      </div>
      <div class="chips">
        <span class="chip k">выучено {{ count(dayWords, 'known') }}</span>
        <span class="chip l">в работе {{ count(dayWords, 'learning') }}</span>
        <span class="chip f">новых {{ count(dayWords, 'fresh') }}</span>
        <span class="chip">минимум {{ hours(m.coreMinutes) }}</span>
        <span class="chip">всё {{ hours(m.minutes) }}</span>
      </div>
      <div class="bar"><i :style="{ width: pct(m) + '%' }" /></div>
      <p class="sub">Сделано из минимума: {{ coreDone(state.marathon, m) }} из {{ coreTotal(m) }}. Всего дел: {{ taskDone(state.marathon, m) }} из {{ m.tasks.length }}.</p>
    </section>

    <ol class="tl">
      <li v-for="t in m.tasks" :key="t.id" :class="[`k-${t.kind}`, { done: isDone(t), now: isNow(t), opt: !t.core }]">
        <div class="time">
          <label class="chk"><input type="checkbox" :checked="isDone(t)" @change="cal.toggleTask(t.id, m.day)" /></label>
          <b>{{ t.time }}</b>
          <small>{{ t.min }} мин</small>
        </div>
        <div class="card">
          <div class="ct">
            <h4>{{ t.title }}</h4>
            <em v-if="isNow(t)" class="b now">сейчас</em>
            <em v-else-if="!t.core" class="b opt">по силам</em>
            <em v-if="t.assign && cal.workOf(t.id).checked" class="b ok">проверено</em>
            <button v-if="hasMaterial(t)" type="button" class="fold" @click="toggle(t.id)">{{ isOpen(t.id) ? 'Свернуть' : 'Открыть' }}</button>
          </div>
          <p class="tx">{{ t.text }}</p>

          <div v-if="t.tools?.length" class="tools">
            <template v-for="tool in t.tools" :key="tool.label">
              <RouterLink v-if="tool.t === 'link'" :to="tool.href" class="btn">{{ tool.label }}</RouterLink>
              <template v-else-if="tool.t === 'tset' && cal.workOf(t.id).setId">
                <RouterLink to="/korean/translate-sets?tab=sets" class="btn go">Открыть набор</RouterLink>
              </template>
              <button v-else type="button" class="btn" :class="{ go: tool.t === 'cards' || (tool.t === 'sentences' && tool.mode === 'build') || tool.t === 'tset' }" :disabled="busy && tool.t === 'tset'" @click="run(tool, m, t)">
                {{ tool.label }}<template v-if="toolCount(tool, m)"> · {{ toolCount(tool, m) }}</template>
              </button>
            </template>
          </div>

          <!-- итог тренажёров дела: верно и ошибки -->
          <div v-if="taskRes(t, m)" class="res">
            <div class="rh">
              <b>Итог: верно {{ taskRes(t, m)!.ok.length }}, ошибки {{ taskRes(t, m)!.bad.length }}<template v-if="taskRes(t, m)!.left">, ещё не пройдено {{ taskRes(t, m)!.left }}</template></b>
              <button type="button" class="fold" @click="cal.setWork(t.id, { res: {} })">Сбросить</button>
            </div>
            <div v-if="taskRes(t, m)!.bad.length" class="rl bad">
              <em>Ошибки: повтори</em>
              <p v-for="s in taskRes(t, m)!.bad" :key="s.k"><span class="ko">{{ s.k }}</span><small>{{ s.t }}</small></p>
            </div>
            <details v-if="taskRes(t, m)!.ok.length" class="rl ok">
              <summary>Верно с первого раза ({{ taskRes(t, m)!.ok.length }}): показать</summary>
              <p v-for="s in taskRes(t, m)!.ok" :key="s.k"><span class="ko">{{ s.k }}</span><small>{{ s.t }}</small></p>
            </details>
          </div>

          <!-- материал дела: слова блока -->
          <div v-if="t.show?.t === 'batch' && isOpen(t.id)" class="mat">
            <label class="inl"><input v-model="hideT" type="checkbox" /> скрыть перевод и пример (наведи, чтобы увидеть)</label>
            <ul class="wl">
              <li v-for="w in shownBatch(t)" :key="w.n" :class="statusOf(w)">
                <i class="dot" :title="statusOf(w) === 'known' ? 'выучено' : statusOf(w) === 'learning' ? 'в работе' : 'новое'" />
                <span class="ko">{{ w.k }}</span>
                <span class="m"><span class="tr" :class="{ hid: hideT }">{{ w.t }}</span> <span class="rd">{{ w.r }}</span></span>
                <span v-if="w.s" class="ex" :class="{ hid: hideT }">
                  <span class="ko">{{ w.s }}</span>
                  <small v-if="exampleRu(w.s)">{{ exampleRu(w.s) }}</small>
                </span>
              </li>
            </ul>
          </div>

          <!-- материал дела: карточки тем -->
          <div v-if="t.show?.t === 'topics' && isOpen(t.id)" class="mat topics">
            <article v-for="c in topicCards(t)" :key="c.id">
              <h5><span class="ko">{{ c.ko }}</span> <small>{{ c.ru }} · {{ c.bk }}</small></h5>
              <p v-if="c.formula" class="fm">{{ c.formula }}</p>
              <p v-if="c.rule" class="ru">{{ c.rule }}</p>
              <ul v-if="c.examples.length">
                <li v-for="e in c.examples" :key="e[0]"><span class="ko">{{ e[0] }}</span><small>{{ e[1] }}</small></li>
              </ul>
            </article>
          </div>

          <!-- материал дела: предложения -->
          <div v-if="t.show?.t === 'sentences' && isOpen(t.id)" class="mat">
            <ol class="sl">
              <li v-for="s in shownSentences(t)" :key="s.ko"><span class="ko">{{ s.ko }}</span><small>{{ s.ru }}</small></li>
            </ol>
          </div>

          <!-- задание с проверкой в Claude -->
          <div v-if="t.assign && isOpen(t.id)" class="mat assign">
            <ol v-if="t.assign.items.length" class="items">
              <li v-for="it in t.assign.items" :key="it">{{ it }}</li>
            </ol>
            <p v-if="t.assign.mode === 'chat'" class="tx">Условия нет: нажми «Скопировать для Claude», вставь в десктопное приложение и отвечай прямо там.</p>
            <div class="tools">
              <button type="button" class="btn go" @click="copyForClaude(t)">Скопировать для Claude</button>
            </div>
            <textarea v-if="manualCopy?.id === t.id" :value="manualCopy.text" readonly rows="8" @focus="($event.target as HTMLTextAreaElement).select()" />
            <input :value="cal.workOf(t.id).verdict" maxlength="300" placeholder="Вердикт Claude, например: 8/10, повторить 들" @input="cal.setWork(t.id, { verdict: ($event.target as HTMLInputElement).value })" />
            <label class="inl"><input type="checkbox" :checked="cal.workOf(t.id).checked" @change="cal.setChecked(t.id, m.day, !cal.workOf(t.id).checked)" /> Claude проверил, идём дальше</label>
          </div>
        </div>
      </li>
    </ol>

    <section class="foot stat">
      <b>Статистика</b>
      <p>
        День {{ m.no }}: верно <b class="g">{{ dayStat.ok }}</b>, ошибки <b class="r">{{ dayStat.bad }}</b><template v-if="dayStat.ok + dayStat.bad"> · точность {{ dayStat.pct }}%</template>.
        Весь марафон: верно <b class="g">{{ allStat.ok }}</b>, ошибки <b class="r">{{ allStat.bad }}</b><template v-if="allStat.ok + allStat.bad"> · точность {{ allStat.pct }}%</template>.
      </p>
      <p v-if="!dayStat.ok && !dayStat.bad" class="mut">Пока нет ответов: статистика появится после карточек, «Найди пару» и перевода на корейский.</p>
      <div v-if="dayStat.wrong.length" class="wr">
        <em>Ошибки дня, повтори:</em>
        <span v-for="[k, t] in dayStat.wrong" :key="k"><span class="ko">{{ k }}</span> <small>{{ t }}</small></span>
      </div>
    </section>

    <section class="foot">
      <b>Грамматика дня</b>
      <div v-for="g in m.topics" :key="g.id"><span class="ko">{{ g.ko }}</span> {{ g.ru }} <small>{{ g.bk }}</small></div>
      <small>Серия «выучено» в прогрессе платформы ставится после {{ KNOWN_STREAK }} верных ответов подряд.</small>
    </section>

    <MarathonBuild v-if="modal?.kind === 'build'" :sentences="modal.sentences" :title="modal.title" @close="modal = null" @result="(ko, ok) => onResult(modal?.taskId ?? '', [[ko, ok]])" />
    <MarathonCards v-else-if="modal?.kind === 'cards'" :words="modal.words" :title="modal.title" :rev="modal.rev" @close="modal = null" @result="(k, ok) => onResult(modal?.taskId ?? '', [[k, ok]])" />
    <MarathonTools v-else-if="modal" :kind="modal.kind" :title="modal.title" :words="modal.words" :dir="modal.dir" @close="modal = null" @result="list => onResult(modal?.taskId ?? '', list)" />
  </div>
</template>

<style scoped>
.mb { display: grid; gap: 16px; color: #2f2c52; }
.top { display: grid; gap: 10px; }
h2 { margin: 0; font-size: 22px; }
.top p, .sub { margin: 4px 0 0; color: #8a86b5; font-size: 14px; font-weight: 500; line-height: 1.5; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.acts button, .btn { padding: 8px 14px; border: 1px solid #e8e4f7; border-radius: 12px; background: #fff; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; text-decoration: none; color: inherit; }
.acts button:hover, .btn:hover { border-color: #8f7cf0; }
.btn.go { color: #fff; border-color: transparent; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.btn:disabled { opacity: .5; cursor: default; }
.fs { display: grid; gap: 14px; padding: 16px; background: #faf8ff; border: 1px solid #e8e4f7; border-radius: 16px; }
.fs .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.fs .tiles div { display: grid; gap: 2px; padding: 12px 14px; background: #fff; border: 1px solid #eeeaf9; border-radius: 14px; }
.fs .tiles b { font-size: 26px; }
.fs .tiles small { font-size: 14px; color: #8a86b5; font-weight: 600; }
.fs .tiles span { font-size: 12px; color: #8a86b5; font-weight: 600; }
.fs .g { color: #2f7a52; }
.fs .r { color: #b44634; }
.ftw { overflow-x: auto; }
.ft { min-width: 520px; width: 100%; border-collapse: collapse; font-size: 14px; background: #fff; border-radius: 12px; overflow: hidden; }
.ft th { text-align: left; padding: 8px 12px; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: #8a86b5; background: #f4f1fd; }
.ft td { padding: 8px 12px; border-top: 1px solid #f0edfa; font-weight: 600; }
.ft tbody tr { cursor: pointer; }
.ft tbody tr:hover, .ft tr.sel { background: #f7f4ff; }
.pb { display: inline-block; width: 90px; height: 8px; margin-right: 6px; vertical-align: middle; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.pb i { display: block; height: 100%; background: linear-gradient(90deg, #8f7cf0, #d64da9); }
.wr2 { display: grid; gap: 6px; font-size: 14px; }
.wr2 .fold { justify-self: start; margin-left: 0; }
.wr2 p { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; }
.wr2 .ko { font-weight: 700; color: #b0368c; }
.wr2 small { color: #8a86b5; }
.fs .mut { margin: 0; color: #8a86b5; font-size: 13px; }
.acts .hot { color: #fff; border: 0; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.why { padding: 14px 16px; background: #faf8ff; border: 1px dashed #d9d0f7; border-radius: 16px; }
.why ul { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13.5px; font-weight: 500; line-height: 1.5; }
.src { margin: 10px 0 0; font-size: 12.5px; color: #8a86b5; }
.src a { color: #8f7cf0; }

.strip { display: grid; grid-template-columns: repeat(11, minmax(0, 1fr)); gap: 6px; }
.strip button { position: relative; display: grid; gap: 1px; justify-items: center; padding: 8px 2px 10px; border: 1.5px solid #e8e4f7; border-radius: 14px; background: #fff; font: inherit; cursor: pointer; overflow: hidden; }
.strip button.sel { border-color: #8f7cf0; box-shadow: 0 0 0 3px rgba(143, 124, 240, .25); }
.strip button.today { background: #fff6fb; }
.strip button.check { border-color: #f0a35c; }
.strip button.final { border-color: #d64da9; }
.strip button.light { background: #f3fbf7; }
.strip .no { font-size: 11px; color: #8a86b5; }
.strip b { font-size: 13px; }
.strip small { font-size: 11px; color: #8a86b5; }
.strip i { position: absolute; left: 0; bottom: 0; height: 4px; width: var(--p); background: linear-gradient(90deg, #8f7cf0, #d64da9); }

.head { display: grid; gap: 8px; padding: 14px 16px; background: rgba(255, 255, 255, .85); border: 1px solid #fff; border-radius: 18px; }
.head h3 { margin: 0; font-size: 20px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { padding: 3px 10px; font-size: 12.5px; background: #f1effa; border-radius: 99px; }
.chip.k { background: #eaf7f0; color: #2c7a52; }
.chip.l { background: #fbeccb; color: #7a5200; }
.chip.f { background: #eef0f6; color: #5b5f78; }
.bar { height: 7px; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #8f7cf0, #d64da9); transition: width .25s; }

.tl { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.tl > li { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 10px; }
.time { display: grid; gap: 2px; justify-items: center; align-content: start; padding-top: 12px; }
.time b { font-size: 15px; }
.time small { color: #8a86b5; font-size: 11.5px; }
.chk input { width: 20px; height: 20px; accent-color: #d64da9; }
.card { display: grid; gap: 8px; padding: 12px 14px; background: #fff; border: 1.5px solid #e8e4f7; border-radius: 16px; }
.tl > li.now .card { border-color: #d64da9; box-shadow: 0 0 0 3px rgba(214, 77, 169, .14); }
.tl > li.done .card { background: #f7f5fc; }
.tl > li.done h4 { text-decoration: line-through; opacity: .55; }
.tl > li.k-rest .card { background: #f3fbf7; border-color: #cdeadb; }
.tl > li.k-exam .card { background: #fff6fb; border-color: #f3c9e2; }
.tl > li.opt:not(.now) .card { border-style: dashed; }
.ct { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.ct h4 { margin: 0; font-size: 16px; }
.b { padding: 1px 9px; font-size: 11px; font-style: normal; color: #fff; border-radius: 99px; }
.b.now { background: #d64da9; }
.b.opt { color: #8a86b5; background: #eeeaf9; }
.b.ok { background: #3d8b5f; }
.fold { margin-left: auto; padding: 4px 12px; border: 1px solid #e8e4f7; border-radius: 10px; background: #fff; font: inherit; font-size: 12px; cursor: pointer; }
.tx { margin: 0; font-size: 13.5px; font-weight: 500; line-height: 1.5; color: #4a4775; }
.tools { display: flex; flex-wrap: wrap; gap: 6px; }
.mat { display: grid; gap: 8px; padding: 10px; background: #faf8ff; border-radius: 12px; }
.inl { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 500; }
.ko { font-family: 'Noto Sans KR', sans-serif; }

.wl { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 4px 8px; }
.wl li { display: grid; grid-template-columns: 14px minmax(64px, 100px) minmax(0, 1fr); gap: 1px 10px; align-items: baseline; padding: 6px 10px; background: #fff; border: 1px solid #ece8f8; border-radius: 10px; }
.wl li.known { background: #f0faf5; border-color: #cdeadb; }
.wl li.learning { background: #fffaf0; border-color: #f4e2b6; }
.dot { width: 9px; height: 9px; border-radius: 99px; background: #d9d4ee; align-self: center; }
.known .dot { background: #3d8b5f; }
.learning .dot { background: #e0a526; }
.wl li > .ko { font-size: 16px; font-weight: 700; }
.m { grid-column: 3; }
.rd { color: #8a86b5; font-size: 12px; }
.tr { font-size: 14px; font-weight: 600; }
.ex { grid-column: 2 / -1; display: grid; font-size: 13px; color: #5b55a0; }
.ex small { color: #8a86b5; font-weight: 500; }
.hid { filter: blur(6px); }
li:hover .hid, li:focus-within .hid, li:active .hid { filter: none; }

.topics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; align-items: start; }
.topics article { padding: 10px 12px; background: #fff; border: 1px solid #ece8f8; border-radius: 12px; }
.topics h5 { margin: 0 0 4px; font-size: 16px; }
.topics h5 .ko { color: #b0368c; }
.topics h5 small { margin-left: 6px; color: #8a86b5; font-weight: 500; }
.fm { margin: 4px 0; padding: 6px 10px; background: #f1effa; border-radius: 8px; font-family: 'Noto Sans KR', sans-serif; font-size: 13.5px; }
.ru { margin: 4px 0; font-size: 13px; font-weight: 500; line-height: 1.5; }
.topics ul { margin: 4px 0 0; padding: 0; list-style: none; display: grid; gap: 3px; }
.topics li, .sl li { display: grid; font-size: 14px; }
.topics li small, .sl li small { color: #8a86b5; font-weight: 500; }
.sl { margin: 0; padding-left: 22px; display: grid; gap: 6px; }
.res { display: grid; gap: 8px; margin-top: 10px; padding: 12px 14px; border: 1px solid #e8e4f7; border-radius: 14px; background: #faf8ff; }
.rh { display: flex; align-items: center; gap: 8px; font-size: 14px; }
.rl { display: grid; gap: 4px; }
.rl em { font-style: normal; font-size: 12px; font-weight: 700; letter-spacing: .04em; }
.rl p { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: baseline; font-size: 15px; }
.rl small { color: #8a86b5; }
.rl.bad em, .rl.bad .ko { color: #b44634; }
.rl.ok summary { color: #2f7a52; font-size: 12px; font-weight: 700; letter-spacing: .04em; cursor: pointer; }
.rl.ok p { margin-top: 4px; }
.stat p { margin: 4px 0; font-size: 14px; }
.stat .g { color: #2f7a52; }
.stat .r { color: #b44634; }
.stat .mut { color: #8a86b5; }
.stat .wr { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 14px; }
.stat .wr em { flex-basis: 100%; font-style: normal; font-size: 12px; font-weight: 700; color: #b44634; }
.stat .wr small { color: #8a86b5; }

.assign .items { margin: 0; padding-left: 22px; columns: 2; column-gap: 40px; font-size: 14px; font-family: 'Noto Sans KR', Archivo, sans-serif; }
.assign .items li { break-inside: avoid; margin-bottom: 4px; }
.assign textarea, .assign input[type='text'], .assign > input:not([type]) { width: 100%; padding: 8px 12px; border: 1px solid #e8e4f7; border-radius: 12px; background: #fff; font: inherit; font-size: 14px; font-family: 'Noto Sans KR', Archivo, sans-serif; box-sizing: border-box; }

.foot { display: grid; gap: 4px; padding: 14px 16px; background: rgba(255, 255, 255, .85); border-radius: 16px; font-size: 14px; font-weight: 500; }
.foot .ko { font-weight: 700; color: #b0368c; }
.foot small { color: #8a86b5; }

@media (max-width: 760px) {
  .topics { grid-template-columns: 1fr; }
  .assign .items { columns: 1; }
  .strip { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .tl > li { grid-template-columns: 1fr; }
  .time { grid-auto-flow: column; justify-content: start; align-items: center; gap: 10px; padding-top: 0; }
  .wl li { grid-template-columns: 14px minmax(0, 1fr); }
  .wl li > .ko, .m, .ex { grid-column: 2; }
  .wl { grid-template-columns: minmax(0, 1fr); }
}
</style>
