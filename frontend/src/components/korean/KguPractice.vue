<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { checkBuild, checkType, type KguPart, type BuildTask, type KguLesson, type KguTask, type MatchTask } from '@/data/korean/kguPractice'
import { useKguStore, KGU_PASS } from '@/stores/kgu'
import type { KguTopic } from '@/data/korean/kgu'
import RichKo from '@/components/korean/RichKo.vue'
import WordWindows from '@/components/korean/WordWindows.vue'
import { useWordWindows } from '@/composables/useWordWindows'
import { analyze } from '@/data/korean/parse'
import { wordByK, wordOfSegment } from '@/data/korean/word-segment'
import { lessonItems, wordTasks as buildWordTasks } from '@/data/korean/lessonWords'

/**
 * Закрепление темы учебника: сначала правило и примеры, потом задания разных видов (выбор формы, поиск ошибки, сборка предложения,
 * пары, ввод). Каждое задание засчитывается один раз; в конце результат пишется в историю, а при достаточном числе верных тема отмечается пройденной.
 */
const props = withDefaults(defineProps<{ topic: KguTopic; lesson: KguLesson | null; hasPage: boolean; backLabel?: string; ruleCard?: string }>(), { backLabel: 'К содержанию' })
const emit = defineEmits<{ back: []; book: []; view: [name: string] }>()
const store = useKguStore()

type Phase = 'read' | 'play' | 'done'
const phase = ref<Phase>('read')
const idx = ref(0)
const right = ref(0)
const answered = ref(false)
const wasRight = ref(false)
const tasks = ref<KguTask[]>([])

const shuffle = <T,>(a: T[]): T[] => {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

/* ---- состояние текущего задания ---- */
const picked = ref<number | null>(null)
const shownOpts = ref<Array<{ text: string; ok: boolean }>>([])
const tiles = ref<string[]>([])
const placed = ref<string[]>([])
const typed = ref('')
const matchLeft = ref<string[]>([])
const matchRight = ref<string[]>([])
const matchSel = ref<string | null>(null)
const matched = ref<string[]>([])
const matchWrong = ref(0)
const wrongFlash = ref('')

const task = computed(() => tasks.value[idx.value] ?? null)

/* ---- разбор примеров: раскрывается плавно, по одному предложению ---- */
const KIND_LABEL: Record<KguPart['kind'], string> = { word: 'слово', particle: 'частица', verb: 'глагол', adj: 'прилагательное', ending: 'окончание', note: 'реплика' }
const openEx = ref<Set<string>>(new Set())
const toggleEx = (ko: string) => {
  const s = new Set(openEx.value)
  if (!s.delete(ko)) s.add(ko)
  openEx.value = s
}
/** предложение с подсвеченным изучаемым: берутся части разбора с пометкой «изучаем» */
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function hl(ko: string, parts?: KguPart[]): Array<{ t: string; hit: boolean }> {
  const hits = [...new Set((parts ?? []).filter(p => p.hit).map(p => p.text))].sort((a, b) => b.length - a.length)
  if (!hits.length) return [{ t: ko, hit: false }]
  return ko.split(new RegExp(`(${hits.map(esc).join('|')})`)).map((t, i) => ({ t, hit: i % 2 === 1 })).filter(x => x.t)
}
/**
 * Блок разбора нажимается: слово или форма глагола открывает окно слова, частица и окончание окно правила (те же окна, что на странице «Слова»).
 * Что не нашлось в словаре и в правилах (формы изучаемой темы вроде «갈까요»), открывает карточку самой темы (`ruleCard`).
 */
type PartTarget = { n: number; tense?: number } | { g: string }
const wins = useWordWindows()
const targets = new Map<string, PartTarget | null>()
function targetOf(p: KguPart): PartTarget | null {
  const k = `${p.kind}|${p.text}|${p.hit ? 1 : 0}`
  if (targets.has(k)) return targets.get(k)!
  let t: PartTarget | null = null
  if (p.kind !== 'note') {
    const segs = analyze(p.text)
    // изучаемая форма урока («갈까요»): разбор сам относит её к теме урока, значит открываем карточку темы, а не слово «가다»
    // слово названо в подписи («от 살다»): оно главнее догадки разбора (살 может быть и 사다 + ㄹ, и 살다)
    const named = /от ([가-힣]+다)(?![가-힣])/.exec(p.gloss)?.[1]
    if (!named && p.hit && props.ruleCard && segs.some(s => s.g === props.ruleCard)) { targets.set(k, { g: props.ruleCard }); return { g: props.ruleCard } }
    for (const s of segs) {
      const w = wordOfSegment(s)
      if (w && (!named || w.word.k === named)) { t = { n: w.word.n, tense: w.tense }; break }
    }
    const byName = named ? wordByK(named) : undefined
    if (!t && byName) t = { n: byName.n }
    t ??= segs.find(s => s.g) ? { g: segs.find(s => s.g)!.g! } : null
    if (!t && p.hit && props.ruleCard) t = { g: props.ruleCard }
  }
  targets.set(k, t)
  return t
}
function openPart(p: KguPart) {
  const t = targetOf(p)
  if (!t) return
  if ('g' in t) wins.openRule(t.g)
  else wins.open(t.n, { tense: t.tense })
}
/* ---- слова урока: 10–25 слов из словаря, плитки открывают окно слова, в конце пары «перевод → слово» ---- */
const isLessonTopic = computed(() => props.topic.id.startsWith('lsn'))
const words = computed(() => (props.lesson && isLessonTopic.value && props.ruleCard ? lessonItems(props.ruleCard, props.topic.id, props.lesson.examples.map(e => e[0])) : []))
const wordTasks = computed<KguTask[]>(() => buildWordTasks(props.topic.id, words.value))
type ReadTab = 'rule' | 'tables' | 'examples' | 'words'
const readTab = ref<ReadTab>('rule')
const tabsEl = ref<HTMLElement | null>(null)
/** Разделы урока по порядку: правило, таблицы, примеры, слова (без пустых). Кнопка внизу ведёт на следующий, а к заданиям только с последнего. */
const readTabs = computed<Array<{ id: ReadTab; label: string; count?: number }>>(() => [
  { id: 'rule', label: 'Правило' },
  ...(props.lesson?.tables?.length ? [{ id: 'tables' as const, label: 'Таблицы', count: props.lesson.tables.length }] : []),
  { id: 'examples', label: 'Примеры', count: props.lesson?.examples.length },
  ...(words.value.length ? [{ id: 'words' as const, label: 'Слова', count: words.value.length }] : []),
])
/** Что сейчас на экране: вкладка чтения или этап заданий. Страница по нему решает, показывать ли тексты рядом (только на «Правиле»). */
watch([phase, readTab], () => emit('view', phase.value === 'read' ? readTab.value : phase.value), { immediate: true })
/** Формула «A + B + C» как схема из плиток со знаками «+» и стрелкой к первому примеру; сложные формулы (с «·», «или») остаются строкой. */
const scheme = computed(() => {
  const f = props.lesson?.formula ?? ''
  if (/[·]| или /.test(f)) return null
  const parts = f.split(/\s+\+\s+/).map(x => x.trim()).filter(Boolean)
  return parts.length >= 2 && parts.length <= 5 && parts.every(p => p.length <= 48) ? parts : null
})
const schemeEx = computed(() => props.lesson?.examples[0] ?? null)
const nextTab = computed(() => readTabs.value[readTabs.value.findIndex(t => t.id === readTab.value) + 1] ?? null)
function goNext() {
  if (!nextTab.value) return start()
  readTab.value = nextTab.value.id
  tabsEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
/** Таблица из двух столбцов и шести и больше строк (часы, числа) удобнее сеткой карточек, чем лентой вниз. */
const isGrid = (t: { head: string[]; rows: string[][] }) => t.head.length === 2 && t.rows.length >= 6
const hasParse = computed(() => !!props.lesson?.examples.some(e => e[2]))
const allOpen = computed(() => !!props.lesson && props.lesson.examples.filter(e => e[2]).every(e => openEx.value.has(e[0])))
const toggleAllEx = () => {
  const withParse = props.lesson?.examples.filter(e => e[2]).map(e => e[0]) ?? []
  openEx.value = allOpen.value ? new Set() : new Set(withParse)
}

function setup(t: KguTask) {
  answered.value = false
  wasRight.value = false
  picked.value = null
  typed.value = ''
  placed.value = []
  matched.value = []
  matchSel.value = null
  matchWrong.value = 0
  if (t.k === 'choose') shownOpts.value = shuffle(t.opts.map((text, i) => ({ text, ok: i === t.a })))
  if (t.k === 'build') tiles.value = shuffle([...t.parts, ...(t.extra ?? [])])
  if (t.k === 'match') {
    matchLeft.value = t.pairs.map(p => p[0])
    matchRight.value = shuffle(t.pairs.map(p => p[1]))
  }
}

function start() {
  if (!props.lesson) return
  tasks.value = [...props.lesson.tasks, ...wordTasks.value]
  idx.value = 0
  right.value = 0
  phase.value = 'play'
  setup(tasks.value[0]!)
}

function finishTask(ok: boolean) {
  answered.value = true
  wasRight.value = ok
  if (ok) right.value++
}

function next() {
  if (idx.value + 1 >= tasks.value.length) {
    phase.value = 'done'
    void store.addAttempt(props.topic.id, right.value, tasks.value.length)
    return
  }
  idx.value++
  setup(tasks.value[idx.value]!)
}

/* ---- выбор ---- */
function pick(i: number) {
  if (answered.value || task.value?.k !== 'choose') return
  picked.value = i
  finishTask(shownOpts.value[i]!.ok)
}

/* ---- сборка ---- */
function putTile(i: number) {
  if (answered.value) return
  placed.value = [...placed.value, tiles.value[i]!]
  tiles.value = tiles.value.filter((_, j) => j !== i)
}
function takeTile(i: number) {
  if (answered.value) return
  tiles.value = [...tiles.value, placed.value[i]!]
  placed.value = placed.value.filter((_, j) => j !== i)
}
function checkBuilt() {
  if (answered.value || !placed.value.length) return
  finishTask(checkBuild(task.value as BuildTask, placed.value))
}

/* ---- пары ---- */
function pickLeft(l: string) {
  if (answered.value || matched.value.includes(l)) return
  matchSel.value = l
}
function pickRight(r: string) {
  const t = task.value as MatchTask
  const l = matchSel.value
  if (answered.value || !l || matched.value.some(m => t.pairs.find(p => p[0] === m)?.[1] === r)) return
  const ok = t.pairs.some(p => p[0] === l && p[1] === r)
  matchSel.value = null
  if (ok) {
    matched.value = [...matched.value, l]
    if (matched.value.length === t.pairs.length) finishTask(matchWrong.value === 0)
  } else {
    matchWrong.value++
    wrongFlash.value = r
    setTimeout(() => (wrongFlash.value = ''), 450)
  }
}
const rightTaken = (r: string) => (task.value as MatchTask).pairs.some(p => p[1] === r && matched.value.includes(p[0]))

/* ---- ввод ---- */
function checkTyped() {
  if (answered.value || !typed.value.trim() || task.value?.k !== 'type') return
  finishTask(checkType(task.value, typed.value))
}

const pct = computed(() => (tasks.value.length ? Math.round((right.value / tasks.value.length) * 100) : 0))
const passed = computed(() => tasks.value.length > 0 && right.value / tasks.value.length >= KGU_PASS)
const bestOf = computed(() => {
  const mine = store.history.filter(h => h.id === props.topic.id)
  return mine.length ? Math.max(...mine.map(h => Math.round((h.right / h.total) * 100))) : null
})
</script>

<template>
  <div class="kp" :class="{ wide: phase === 'read' && readTab !== 'rule', mid: phase !== 'read' }">
    <WordWindows v-if="hasParse || words.length" />
    <header class="hero">
      <div class="htop">
        <button type="button" class="back" @click="emit('back')">← {{ backLabel }}</button>
        <div class="acts">
          <button v-if="hasPage" type="button" class="ghost" @click="emit('book')">Страница книги {{ topic.page }}</button>
          <button type="button" class="ghost" :class="{ on: store.isDone(topic.id) }" @click="store.toggle(topic.id)">{{ store.isDone(topic.id) ? '✓ Пройдено' : 'Отметить пройденной' }}</button>
        </div>
      </div>
      <small class="unit">{{ topic.groupTitle }}</small>
      <h2>{{ topic.title }}</h2>
      <ol v-if="lesson" class="steps" aria-label="Этапы урока">
        <li :class="{ on: phase === 'read' }"><b>1</b>Читаем</li>
        <li :class="{ on: phase === 'play' }"><b>2</b>Задания</li>
        <li :class="{ on: phase === 'done' }"><b>3</b>Итог</li>
      </ol>
    </header>

    <template v-if="!lesson">
      <div class="card empty">
        <b>Задания по этой теме готовятся.</b>
        <p>Пока можно прочитать страницы книги справа и отметить тему пройденной вручную. Задания добавляются по темам одну за другой.</p>
      </div>
    </template>

    <template v-else-if="phase === 'read'">
      <nav ref="tabsEl" class="read-tabs" aria-label="Разделы урока">
        <button v-for="t in readTabs" :key="t.id" type="button" :class="{ on: readTab === t.id }" @click="readTab = t.id">{{ t.label }}<small v-if="t.count">{{ t.count }}</small></button>
      </nav>
      <section v-show="readTab === 'rule'" class="card rulebox">
        <h3><i class="dot" />Правило</h3>
        <div v-if="scheme" class="scheme">
          <div class="chain">
            <template v-for="(p, i) in scheme" :key="i"><i v-if="i" class="plus">+</i><span class="chip"><RichKo :text="p" /></span></template>
          </div>
          <div v-if="schemeEx" class="result"><i class="arrow">↓</i><span class="sko">{{ schemeEx[0] }}</span><span class="sru">{{ schemeEx[1] }}</span></div>
        </div>
        <p v-else class="formula"><RichKo :text="lesson.formula" /></p>
        <ol class="rule"><li v-for="r in lesson.rule" :key="r"><RichKo :text="r" /></li></ol>
      </section>
      <section v-if="lesson.tables?.length" v-show="readTab === 'tables'" class="card">
        <h3><i class="dot g" />Таблицы<span class="cnt">{{ lesson.tables.length }}</span></h3>
        <div class="tb-wrap">
        <div v-for="(t, i) in lesson.tables" :key="i" class="tb" :class="{ wide: isGrid(t) || t.head.length >= 4 }">
          <h4 v-if="t.title">{{ t.title }}</h4>
          <div v-if="isGrid(t)" class="tb-grid">
            <div v-for="(r, k) in t.rows" :key="k" class="grid-cell"><small>{{ r[0] }}</small><i>↓</i><b>{{ r[1] }}</b></div>
          </div>
          <div v-else class="tb-scroll">
            <table>
              <thead><tr><th v-for="(h, j) in t.head" :key="j"><RichKo :text="h" /></th></tr></thead>
              <tbody><tr v-for="(r, k) in t.rows" :key="k"><td v-for="(c, j) in r" :key="j"><RichKo :text="c" /></td></tr></tbody>
            </table>
          </div>
          <p v-if="t.note" class="tb-note"><RichKo :text="t.note" /></p>
        </div>
        </div>
      </section>
      <section v-show="readTab === 'examples'" class="card">
        <h3><i class="dot b" />Примеры<span class="cnt">{{ lesson.examples.length }}</span><button v-if="hasParse" type="button" class="all" @click="toggleAllEx">{{ allOpen ? 'свернуть разборы' : 'разобрать все' }}</button></h3>
        <p v-if="hasParse" class="tip">Нажми на блок в разборе: откроется окно слова или правила.</p>
        <div class="ex-grid">
        <div v-for="([ko, ru, parts], n) in lesson.examples" :key="ko" class="ex" :class="{ on: openEx.has(ko) }">
          <div class="exh">
            <b class="n">{{ n + 1 }}</b>
            <div class="txt">
              <span class="ko"><template v-for="(x, i) in hl(ko, parts)" :key="i"><mark v-if="x.hit">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span>
              <span class="ru">{{ ru }}</span>
            </div>
            <button v-if="parts" type="button" class="how" :aria-expanded="openEx.has(ko)" @click="toggleEx(ko)">{{ openEx.has(ko) ? 'скрыть разбор' : 'разбор ›' }}</button>
          </div>
          <div v-if="parts" class="fold" :aria-hidden="!openEx.has(ko)">
            <div class="inner">
              <div class="parts">
                <component :is="targetOf(p) ? 'button' : 'div'" v-for="(p, i) in parts" :key="i" :type="targetOf(p) ? 'button' : undefined" class="part" :class="[p.kind, { hit: p.hit, pick: targetOf(p) }]" :title="targetOf(p) ? 'Открыть окно' : undefined" @click="openPart(p)">
                  <small>{{ p.hit ? 'изучаем' : KIND_LABEL[p.kind] }}</small>
                  <b>{{ p.text }}</b>
                  <span>{{ p.gloss }}</span>
                  <em v-if="targetOf(p)" class="op">открыть ›</em>
                </component>
              </div>
            </div>
          </div>
        </div>
        </div>
      </section>
      <section v-if="words.length" v-show="readTab === 'words'" class="card">
        <h3><i class="dot p" />Слова урока<span class="cnt">{{ words.length }}</span></h3>
        <p class="tip">Нажми на слово: откроется окно со словом. Набор не меняется: после заданий по теме идут {{ wordTasks.length }} заданий на эти слова.</p>
        <div class="word-cards">
          <button v-for="w in words" :key="w.ko" type="button" class="word-card" @click="wins.open(w.n)">
            <span class="word-top"><b>{{ w.ko }}</b><em>{{ w.ru }}</em></span>
            <span v-if="w.ex" class="word-ex"><span class="word-ko"><RichKo :text="w.ex[0]" /></span><span class="word-ru">{{ w.ex[1] }}</span></span>
          </button>
        </div>
      </section>
      <div class="go">
        <button type="button" class="primary big" @click="goNext">{{ nextTab ? `Дальше: ${nextTab.label} →` : `Прочитал(а), к заданиям (${lesson.tasks.length + wordTasks.length}: тема и слова) →` }}</button>
        <span v-if="bestOf !== null" class="best">Лучший результат: {{ bestOf }}%</span>
      </div>
      <p class="src">{{ lesson.source }}</p>
    </template>

    <template v-else-if="phase === 'play' && task">
      <div class="bar"><i :style="{ width: (idx / tasks.length) * 100 + '%' }" /></div>
      <div class="meta"><span>Задание <b>{{ idx + 1 }}</b> из {{ tasks.length }}</span><span class="rt">верно {{ right }}</span></div>

      <section class="card play">
        <template v-if="task.k === 'choose'">
          <small class="lab">{{ task.label }}</small>
          <p class="q">{{ task.q }}</p>
          <div class="opts">
            <button v-for="(o, i) in shownOpts" :key="o.text" type="button" class="opt" :class="{ ok: answered && o.ok, bad: answered && picked === i && !o.ok }" :disabled="answered" @click="pick(i)">{{ o.text }}</button>
          </div>
        </template>

        <template v-else-if="task.k === 'build'">
          <small class="lab">Собери предложение</small>
          <p class="q">{{ task.ru }}</p>
          <div class="line" :class="{ ok: answered && wasRight, bad: answered && !wasRight }">
            <button v-for="(p, i) in placed" :key="p + i" type="button" class="tile" :disabled="answered" @click="takeTile(i)">{{ p }}</button>
            <span v-if="!placed.length" class="hint">нажимай на плитки по порядку</span>
          </div>
          <div class="tiles"><button v-for="(p, i) in tiles" :key="p + i" type="button" class="tile" :disabled="answered" @click="putTile(i)">{{ p }}</button></div>
          <button v-if="!answered" type="button" class="primary" :disabled="!placed.length" @click="checkBuilt">Проверить</button>
        </template>

        <template v-else-if="task.k === 'match'">
          <small class="lab">Найди пары</small>
          <p class="q">{{ task.q }}</p>
          <div class="pairs">
            <div class="col">
              <button v-for="l in matchLeft" :key="l" type="button" class="opt" :class="{ sel: matchSel === l, ok: matched.includes(l) }" :disabled="answered || matched.includes(l)" @click="pickLeft(l)">{{ l }}</button>
            </div>
            <div class="col">
              <button v-for="r in matchRight" :key="r" type="button" class="opt ko" :class="{ ok: rightTaken(r), bad: wrongFlash === r }" :disabled="answered || rightTaken(r)" @click="pickRight(r)">{{ r }}</button>
            </div>
          </div>
          <p v-if="matchWrong" class="hint">Ошибок в парах: {{ matchWrong }} (задание засчитывается без ошибок)</p>
        </template>

        <template v-else>
          <small class="lab">{{ task.label }}</small>
          <p class="q">{{ task.q }}</p>
          <p v-if="task.hint && !answered" class="hint">Подсказка: {{ task.hint }}</p>
          <form class="typed" @submit.prevent="checkTyped">
            <input v-model="typed" type="text" lang="ko" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="напиши по-корейски" :disabled="answered" :class="{ ok: answered && wasRight, bad: answered && !wasRight }" />
            <button v-if="!answered" type="submit" class="primary" :disabled="!typed.trim()">Проверить</button>
          </form>
          <p v-if="answered && !wasRight" class="good">Верно: {{ task.a[0] }}</p>
        </template>

        <div v-if="answered" class="fb" :class="wasRight ? 'ok' : 'bad'">
          <p class="why"><b>{{ wasRight ? 'Верно!' : 'Пока нет.' }}</b> <RichKo :text="task.why" /></p>
          <button type="button" class="primary" @click="next">{{ idx + 1 >= tasks.length ? 'Итог' : 'Дальше →' }}</button>
        </div>
      </section>
    </template>

    <template v-else-if="phase === 'done'">
      <section class="card done">
        <h3>{{ passed ? 'Тема закреплена!' : 'Почти, повтори ещё раз' }}</h3>
        <p class="score">{{ right }} из {{ tasks.length }} <span>({{ pct }}%)</span></p>
        <p>{{ passed ? 'Тема отмечена пройденной, результат записан в историю.' : `Чтобы тема отметилась сама, нужно набрать от ${Math.round(KGU_PASS * 100)}%. Результат записан в историю.` }}</p>
        <div class="go">
          <button type="button" class="primary" @click="start">Ещё раз</button>
          <button type="button" class="ghost" @click="phase = 'read'">Перечитать правило</button>
          <button type="button" class="ghost" @click="emit('back')">{{ backLabel }}</button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.kp { --pk: #e86bc0; --pk-d: #b83a92; --bl: #5f7fe0; --grad: linear-gradient(120deg, #ffe0f3 0%, #ece4ff 55%, #dfeaff 100%); display: flex; flex-direction: column; gap: 14px; max-width: 760px; margin-top: 14px; }
.kp.wide { max-width: 100%; }
.kp.mid { margin-inline: auto; }
.hero { position: relative; overflow: hidden; display: flex; flex-direction: column; gap: 6px; padding: 16px 20px 18px; border: 1px solid rgba(214, 77, 169, .22); border-radius: 22px; background: var(--grad); box-shadow: 0 10px 28px -16px rgba(120, 90, 200, .5); }
.hero::after { content: '✳︎'; position: absolute; right: 18px; top: 40px; font-size: 92px; line-height: 1; color: rgba(214, 77, 169, .12); pointer-events: none; }
.hero .htop { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.unit { align-self: flex-start; margin-top: 6px; padding: 3px 11px; border-radius: 999px; background: rgba(255, 255, 255, .75); color: var(--pk-d); font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
.hero h2 { margin: 2px 0 0; font-family: var(--ko); font-size: clamp(26px, 5vw, 38px); line-height: 1.2; color: #2a2358; word-break: keep-all; }
.dot.g { background: linear-gradient(135deg, #5ec59a, #a5e6c9); box-shadow: 0 0 0 4px rgba(63, 166, 107, .18); }
.tb-wrap { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr)); gap: 14px; margin-top: 12px; align-items: start; }
.tb { padding: 12px; border-radius: 16px; background: rgba(255, 255, 255, .6); border: 1px solid rgba(120, 110, 200, .14); }
.tb.wide { grid-column: 1 / -1; }
.ex-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 12px; align-items: start; }
.scheme { margin: 0 0 14px; padding: 14px 16px; border: 1.5px solid rgba(232, 107, 192, .45); border-radius: 16px; background: linear-gradient(120deg, rgba(255, 224, 243, .6), rgba(223, 234, 255, .6)); }
.chain { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.chip { padding: 7px 14px; border-radius: 12px; background: #fff; box-shadow: 0 2px 10px -4px rgba(184, 58, 146, .45); font-weight: 700; color: #2a2358; }
.plus { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: linear-gradient(135deg, var(--pk), var(--bl)); color: #fff; font-style: normal; font-weight: 800; font-size: 14px; }
.result { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed rgba(184, 58, 146, .35); }
.arrow { color: var(--pk-d); font-style: normal; font-weight: 800; font-size: 18px; }
.sko { font-size: 17px; font-weight: 700; color: var(--pk-d); }
.sru { font-size: 13px; color: #6b70a8; }
.word-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); gap: 10px; margin-top: 12px; }
.word-card { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; padding: 11px 14px; border: 1px solid rgba(184, 58, 146, .18); border-radius: 14px; background: #fff; font: inherit; text-align: left; cursor: pointer; transition: transform .15s, box-shadow .15s; }
.word-card:hover { transform: translateY(-2px); box-shadow: 0 8px 18px -10px rgba(184, 58, 146, .6); }
.word-top { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.word-top b { font-size: 18px; color: var(--pk-d); }
.word-top em { font-style: normal; font-size: 14px; color: #2a2358; }
.word-ex { display: flex; flex-direction: column; gap: 2px; width: 100%; padding-top: 6px; border-top: 1px dashed rgba(120, 110, 200, .25); }
.word-ko { font-size: 14px; }
.word-ru { font-size: 12px; color: #6b70a8; }
.tb h4 { margin: 0 0 6px; font-size: 14px; color: var(--pk-d); }
.tb-scroll { overflow-x: auto; border-radius: 12px; border: 1px solid rgba(120, 110, 200, .18); }
.tb table { width: 100%; border-collapse: collapse; font-size: 14px; }
.tb th { padding: 7px 10px; background: rgba(232, 107, 192, .1); color: #6b70a8; font-size: 12px; text-align: left; white-space: nowrap; }
.tb td { padding: 7px 10px; border-top: 1px solid rgba(120, 110, 200, .12); vertical-align: top; }
.tb tbody tr:nth-child(even) td { background: rgba(120, 110, 200, .04); }
.tb-note { margin: 6px 2px 0; font-size: 13px; color: #6b70a8; }
.read-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 2px 0 12px; }
.read-tabs button { display: inline-flex; align-items: center; gap: 7px; padding: 8px 16px; border: 0; border-radius: 999px; background: rgba(255, 255, 255, .8); color: #6b70a8; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; box-shadow: 0 1px 0 rgba(120, 110, 200, .15); transition: background .15s, color .15s, transform .15s; }
.read-tabs button:hover { transform: translateY(-1px); }
.read-tabs button.on { background: linear-gradient(135deg, var(--pk), var(--bl)); color: #fff; box-shadow: 0 6px 16px -8px rgba(184, 58, 146, .7); }
.read-tabs small { padding: 1px 7px; border-radius: 999px; background: rgba(120, 110, 200, .16); font-size: 11px; }
.read-tabs button.on small { background: rgba(255, 255, 255, .28); }
.tb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 8px; }
.grid-cell { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 1px; padding: 9px 12px; border-radius: 12px; background: linear-gradient(135deg, rgba(232, 107, 192, .08), rgba(95, 127, 224, .08)); border: 1px solid rgba(120, 110, 200, .14); }
.grid-cell small { font-size: 12px; color: #6b70a8; font-weight: 600; }
.grid-cell i { font-style: normal; font-size: 11px; color: var(--pk); line-height: 1; }
.grid-cell b { font-size: 16px; color: var(--pk-d); }
.steps { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 0; padding: 0; list-style: none; }
.steps li { display: flex; align-items: center; gap: 7px; padding: 4px 12px 4px 5px; border-radius: 999px; background: rgba(255, 255, 255, .55); color: #6b70a8; font-size: 13px; font-weight: 600; transition: background .2s, color .2s; }
.steps li b { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: rgba(120, 110, 200, .18); font-size: 12px; }
.steps li.on { background: #fff; color: var(--pk-d); box-shadow: 0 2px 10px -4px rgba(184, 58, 146, .5); }
.steps li.on b { background: linear-gradient(135deg, var(--pk), var(--bl)); color: #fff; }
.acts { display: flex; gap: 8px; flex-wrap: wrap; }
.ghost, .back { padding: 7px 14px; border: 1px solid rgba(120, 110, 200, .25); border-radius: 999px; background: rgba(255, 255, 255, .8); color: inherit; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: border-color .15s, background .15s; }
.ghost:hover, .back:hover { border-color: var(--pk); }
.ghost.on { background: linear-gradient(135deg, var(--pk), var(--bl)); border-color: transparent; color: #fff; }
.card { border: 1px solid var(--line); border-radius: 20px; background: var(--surface); padding: 18px 20px; box-shadow: 0 8px 22px -18px rgba(80, 60, 160, .5); }
.card h3 { display: flex; align-items: center; gap: 9px; margin: 0 0 12px; font-size: 15px; letter-spacing: .02em; color: #3d3a66; }
.dot { width: 11px; height: 11px; border-radius: 50%; background: linear-gradient(135deg, var(--pk), #ff9bd9); box-shadow: 0 0 0 4px rgba(232, 107, 192, .18); }
.dot.b { background: linear-gradient(135deg, var(--bl), #8fb0ff); box-shadow: 0 0 0 4px rgba(95, 127, 224, .18); }
.cnt { padding: 1px 9px; border-radius: 999px; background: rgba(95, 127, 224, .14); color: #4a64c8; font-size: 12px; font-weight: 700; }
.empty p { margin: 6px 0 0; color: var(--muted); line-height: 1.5; }
.formula { margin: 0 0 14px; padding: 14px 16px; border: 1.5px solid rgba(232, 107, 192, .45); border-radius: 16px; background: linear-gradient(120deg, rgba(255, 224, 243, .6), rgba(223, 234, 255, .6)); font-size: 16px; font-weight: 700; line-height: 1.7; color: #2a2358; }
.formula :deep(.rk) { background: #fff; box-shadow: 0 1px 6px -2px rgba(184, 58, 146, .4); }
.rule { margin: 0; padding: 0; list-style: none; counter-reset: r; display: flex; flex-direction: column; gap: 10px; line-height: 1.65; font-size: 15px; }
.rule li { position: relative; padding: 2px 0 2px 38px; counter-increment: r; }
.rule li::before { content: counter(r); position: absolute; left: 0; top: 1px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; background: linear-gradient(135deg, var(--pk), var(--bl)); color: #fff; font-size: 13px; font-weight: 800; }
.ex { display: flex; flex-direction: column; padding: 12px 14px; border: 1px solid rgba(120, 110, 200, .16); border-radius: 14px; background: rgba(255, 255, 255, .7); }
.exh { display: flex; align-items: flex-start; gap: 12px; }
.exh .n { flex: none; display: grid; place-items: center; width: 24px; height: 24px; margin-top: 3px; border-radius: 8px; background: rgba(95, 127, 224, .14); color: #4a64c8; font-size: 12px; font-weight: 800; }
.txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ex .ko { font-family: var(--ko); font-size: 19px; line-height: 1.45; word-break: keep-all; }
.ex mark { background: none; color: var(--pk-d); font-weight: 700; }
.ex .ru { font-size: 14px; color: var(--muted); }
.all { margin-left: auto; padding: 0; border: 0; background: none; color: var(--pk-d); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.all:hover { text-decoration: underline; }
.how { flex: none; align-self: flex-start; padding: 4px 12px; border: 1px solid rgba(232, 107, 192, .5); border-radius: 999px; background: #fff; color: var(--pk-d); font: inherit; font-size: 12.5px; font-weight: 700; cursor: pointer; transition: background .15s, color .15s; }
.how:hover, .ex.on .how { background: var(--pk); color: #fff; }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .3s ease; }
.ex.on .fold { grid-template-rows: 1fr; }
.fold > .inner { min-height: 0; overflow: hidden; }
.fold > .inner > .parts { padding: 10px 2px 4px 36px; }
.parts { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; }
.part { --pt: rgba(125, 100, 200, .12); --pl: var(--line); --pi: var(--muted); display: flex; flex-direction: column; gap: 2px; max-width: min(230px, 100%); padding: 8px 12px; border: 1.5px solid var(--pl); border-radius: 14px; background: var(--pt); }
.tip { margin: -4px 0 8px; font-size: 13px; color: var(--muted); }
.part { font: inherit; color: inherit; text-align: left; }
.part.pick { cursor: pointer; transition: transform .15s, box-shadow .15s; }
.part.pick:hover { transform: translateY(-2px); box-shadow: 0 8px 14px -10px rgba(80, 60, 160, .7); }
.part .op { margin-top: 2px; font-size: 11.5px; font-style: normal; font-weight: 700; color: var(--pk-d); }
.part small { font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--pi); }
.part b { font-family: var(--ko); font-size: 20px; line-height: 1.15; color: var(--pi); }
.part span { font-size: 13px; line-height: 1.35; }
.part.word { --pt: rgba(120, 120, 140, .1); --pi: inherit; }
.part.particle { --pt: rgba(232, 107, 192, .16); --pl: #e86bc0; --pi: #d64da9; }
.part.verb { --pt: rgba(95, 127, 224, .16); --pl: #5f7fe0; --pi: #4a64c8; }
.part.adj { --pt: rgba(95, 190, 224, .16); --pl: #4fb4d8; --pi: #2d86a8; }
.part.ending { --pt: rgba(58, 168, 108, .16); --pl: #3aa86c; --pi: #2f7a52; }
.part.note { --pt: transparent; --pl: transparent; --pi: var(--muted); padding: 8px 4px; }
.part.hit { --pl: var(--gold); border-width: 2px; padding: 7px 11px; }
.part.hit small { color: var(--gold); }
@media (prefers-reduced-motion: reduce) { .fold { transition: none; } }
.go { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.best { font-size: 13px; color: var(--muted); }
.src { margin: 0; font-size: 12.5px; color: var(--muted); }
.primary { padding: 9px 18px; border: 0; border-radius: 999px; background: linear-gradient(120deg, var(--pk), var(--bl)); color: #fff; font: inherit; font-weight: 700; cursor: pointer; box-shadow: 0 8px 18px -10px rgba(184, 58, 146, .8); transition: opacity .15s, transform .15s; }
.primary.big { padding: 13px 26px; font-size: 16px; }
.primary:hover:not(:disabled) { transform: translateY(-2px); }
.primary:disabled { opacity: .45; cursor: default; box-shadow: none; }
.bar { height: 10px; border-radius: 6px; background: rgba(120, 110, 200, .15); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 6px; background: linear-gradient(90deg, var(--pk), var(--bl)); transition: width .35s ease; }
.meta { display: flex; justify-content: space-between; font-size: 13px; color: var(--muted); }
.meta b { color: #3d3a66; }
.rt { padding: 1px 10px; border-radius: 999px; background: rgba(63, 166, 107, .14); color: #2f8a57; font-weight: 700; }
.play { display: flex; flex-direction: column; gap: 14px; }
.lab { align-self: flex-start; padding: 3px 12px; border-radius: 999px; background: rgba(95, 127, 224, .14); color: #4a64c8; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
.q { margin: 0; font-family: var(--ko); font-size: 22px; line-height: 1.5; color: #2a2358; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); gap: 10px; }
.opt { padding: 13px 14px; border: 1.5px solid var(--line); border-radius: 16px; background: var(--surface); color: inherit; font: inherit; font-family: var(--ko); font-size: 18px; cursor: pointer; transition: border-color .15s, background .15s, transform .15s, box-shadow .15s; }
.opt:hover:not(:disabled) { border-color: var(--pk); transform: translateY(-2px); box-shadow: 0 8px 16px -12px rgba(184, 58, 146, .7); }
.opt.sel { border-color: var(--pk); background: rgba(232, 107, 192, .12); }
.opt.ok { border-color: #3fa66b; background: rgba(63, 166, 107, .14); }
.opt.bad { border-color: #d0506d; background: rgba(208, 80, 109, .12); }
.opt:disabled { cursor: default; }
.line { min-height: 58px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border: 1.5px dashed rgba(120, 110, 200, .4); border-radius: 16px; background: rgba(120, 110, 200, .04); }
.line.ok { border-color: #3fa66b; } .line.bad { border-color: #d0506d; }
.tiles { display: flex; flex-wrap: wrap; gap: 8px; }
.tile { padding: 9px 15px; border: 1px solid var(--line); border-radius: 13px; background: #fff; color: inherit; font: inherit; font-family: var(--ko); font-size: 18px; cursor: pointer; box-shadow: 0 2px 6px rgba(40, 30, 70, .12); transition: transform .15s; }
.tile:hover:not(:disabled) { transform: translateY(-2px); }
.hint { margin: 0; font-size: 13px; color: var(--muted); }
.pairs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.col { display: flex; flex-direction: column; gap: 8px; }
.typed { display: flex; flex-wrap: wrap; gap: 10px; }
.typed input { flex: 1; min-width: 200px; padding: 12px 15px; border: 1.5px solid var(--line); border-radius: 16px; background: var(--surface); color: inherit; font: inherit; font-family: var(--ko); font-size: 19px; }
.typed input:focus { outline: none; border-color: var(--pk); }
.typed input.ok { border-color: #3fa66b; } .typed input.bad { border-color: #d0506d; }
.good { margin: 0; color: #2f8a57; font-weight: 600; }
.fb { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px 16px; border-radius: 16px; line-height: 1.6; font-size: 14.5px; }
.fb .why { margin: 0; }
.fb.ok { background: rgba(63, 166, 107, .12); } .fb.bad { background: rgba(208, 80, 109, .1); }
.done { text-align: center; display: flex; flex-direction: column; gap: 8px; align-items: center; padding: 26px 20px; background: var(--grad); }
.done h3 { justify-content: center; font-size: 20px; margin: 0; letter-spacing: 0; }
.score { margin: 0; font-size: 46px; font-weight: 800; background: linear-gradient(120deg, var(--pk-d), var(--bl)); -webkit-background-clip: text; background-clip: text; color: transparent; }
.score span { font-size: 18px; font-weight: 600; }
.done p { margin: 0; color: var(--muted); }
@media (max-width: 560px) { .hero { padding: 14px 14px 16px; } .card { padding: 15px 14px; } .fold > .inner > .parts { padding-left: 2px; } .exh { flex-wrap: wrap; } .pairs { grid-template-columns: 1fr; } }
</style>
