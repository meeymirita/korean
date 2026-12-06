<script setup lang="ts">
import { computed, ref } from 'vue'
import { checkBuild, checkType, type KguPart, type BuildTask, type KguLesson, type KguTask, type MatchTask } from '@/data/korean/kguPractice'
import { useKguStore, KGU_PASS } from '@/stores/kgu'
import type { KguTopic } from '@/data/korean/kgu'

/**
 * Закрепление темы учебника: сначала правило и примеры, потом задания разных видов (выбор формы, поиск ошибки, сборка предложения,
 * пары, ввод). Каждое задание засчитывается один раз; в конце результат пишется в историю, а при достаточном числе верных тема отмечается пройденной.
 */
const props = withDefaults(defineProps<{ topic: KguTopic; lesson: KguLesson | null; hasPage: boolean; backLabel?: string }>(), { backLabel: 'К содержанию' })
const emit = defineEmits<{ back: []; book: [] }>()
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
  tasks.value = props.lesson.tasks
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
  <div class="kp">
    <div class="top">
      <button type="button" class="back" @click="emit('back')">← {{ backLabel }}</button>
      <div class="ttl">
        <small>{{ topic.groupTitle }}</small>
        <h2>{{ topic.title }}</h2>
      </div>
      <div class="acts">
        <button v-if="hasPage" type="button" class="ghost" @click="emit('book')">Страница книги {{ topic.page }}</button>
        <button type="button" class="ghost" :class="{ on: store.isDone(topic.id) }" @click="store.toggle(topic.id)">{{ store.isDone(topic.id) ? '✓ Пройдено' : 'Отметить пройденной' }}</button>
      </div>
    </div>

    <template v-if="!lesson">
      <div class="card empty">
        <b>Задания по этой теме готовятся.</b>
        <p>Пока можно прочитать страницы книги справа и отметить тему пройденной вручную. Задания добавляются по темам одну за другой.</p>
      </div>
    </template>

    <template v-else-if="phase === 'read'">
      <section class="card">
        <h3>Правило</h3>
        <p class="formula">{{ lesson.formula }}</p>
        <ul class="rule"><li v-for="r in lesson.rule" :key="r">{{ r }}</li></ul>
      </section>
      <section class="card">
        <h3>Примеры<button v-if="hasParse" type="button" class="all" @click="toggleAllEx">{{ allOpen ? 'свернуть разборы' : 'разобрать все' }}</button></h3>
        <div v-for="[ko, ru, parts] in lesson.examples" :key="ko" class="ex" :class="{ on: openEx.has(ko) }">
          <span class="ko">{{ ko }}</span>
          <span class="ru">{{ ru }}</span>
          <template v-if="parts">
            <button type="button" class="how" :aria-expanded="openEx.has(ko)" @click="toggleEx(ko)">{{ openEx.has(ko) ? 'скрыть разбор' : 'разбор ›' }}</button>
            <div class="fold" :aria-hidden="!openEx.has(ko)">
              <div class="inner">
                <div class="parts">
                  <div v-for="(p, i) in parts" :key="i" class="part" :class="[p.kind, { hit: p.hit }]">
                    <small>{{ p.hit ? 'изучаем' : KIND_LABEL[p.kind] }}</small>
                    <b>{{ p.text }}</b>
                    <span>{{ p.gloss }}</span>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </section>
      <div class="go">
        <button type="button" class="primary" @click="start">Прочитал(а), к заданиям ({{ lesson.tasks.length }}) →</button>
        <span v-if="bestOf !== null" class="best">Лучший результат: {{ bestOf }}%</span>
      </div>
      <p class="src">{{ lesson.source }}</p>
    </template>

    <template v-else-if="phase === 'play' && task">
      <div class="bar"><i :style="{ width: (idx / tasks.length) * 100 + '%' }" /></div>
      <div class="meta">Задание {{ idx + 1 }} из {{ tasks.length }} · верно {{ right }}</div>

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
          <b>{{ wasRight ? 'Верно!' : 'Пока нет.' }}</b> {{ task.why }}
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
.kp { display: flex; flex-direction: column; gap: 14px; max-width: 760px; margin-top: 14px; }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; }
.ttl { flex: 1; min-width: 200px; }
.ttl small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
.ttl h2 { margin: 2px 0 0; font-size: 20px; line-height: 1.3; }
.acts { display: flex; gap: 8px; flex-wrap: wrap; }
.ghost, .back { padding: 7px 14px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: inherit; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: border-color .15s, background .15s; }
.ghost:hover, .back:hover { border-color: var(--gold); }
.ghost.on { background: var(--gold); border-color: var(--gold); color: #fff; }
.card { border: 1px solid var(--line); border-radius: 18px; background: var(--surface); padding: 16px 18px; }
.card h3 { margin: 0 0 8px; font-size: 14px; letter-spacing: .03em; color: var(--muted); }
.empty p { margin: 6px 0 0; color: var(--muted); line-height: 1.5; }
.formula { margin: 0 0 8px; padding: 8px 12px; border-radius: 12px; background: rgba(125, 100, 200, .08); font-weight: 600; line-height: 1.45; }
.rule { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; line-height: 1.5; font-size: 14.5px; }
.ex { display: flex; flex-direction: column; gap: 1px; padding: 8px 0; border-top: 1px dashed var(--line); }
.ex:first-of-type { border-top: 0; }
.ex .ko { font-size: 17px; }
.ex .ru { font-size: 13.5px; color: var(--muted); }
.card h3 { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.all, .how { padding: 0; border: 0; background: none; color: var(--gold); font: inherit; font-size: 13px; font-weight: 600; letter-spacing: 0; text-transform: none; cursor: pointer; }
.all:hover, .how:hover { text-decoration: underline; }
.how { align-self: flex-start; margin-top: 2px; }
.fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows .3s ease; }
.ex.on .fold { grid-template-rows: 1fr; }
.fold > .inner { min-height: 0; overflow: hidden; }
.fold > .inner > .parts { padding: 8px 2px 4px; }
.parts { display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px; }
.part { --pt: rgba(125, 100, 200, .12); --pl: var(--line); --pi: var(--muted); display: flex; flex-direction: column; gap: 2px; max-width: min(230px, 100%); padding: 8px 12px; border: 1.5px solid var(--pl); border-radius: 12px; background: var(--pt); }
.part small { font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: var(--pi); }
.part b { font-size: 20px; line-height: 1.15; color: var(--pi); }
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
.primary { padding: 9px 18px; border: 0; border-radius: 999px; background: var(--gold); color: #fff; font: inherit; font-weight: 700; cursor: pointer; transition: opacity .15s, transform .15s; }
.primary:hover:not(:disabled) { transform: translateY(-1px); }
.primary:disabled { opacity: .45; cursor: default; }
.bar { height: 6px; border-radius: 3px; background: var(--line); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--gold); transition: width .3s ease; }
.meta { font-size: 13px; color: var(--muted); }
.play { display: flex; flex-direction: column; gap: 12px; }
.lab { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
.q { margin: 0; font-size: 19px; line-height: 1.5; }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr)); gap: 10px; }
.opt { padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: inherit; font: inherit; font-size: 17px; cursor: pointer; transition: border-color .15s, background .15s, transform .15s; }
.opt:hover:not(:disabled) { border-color: var(--gold); transform: translateY(-1px); }
.opt.sel { border-color: var(--gold); background: rgba(125, 100, 200, .1); }
.opt.ok { border-color: #3fa66b; background: rgba(63, 166, 107, .14); }
.opt.bad { border-color: #d0506d; background: rgba(208, 80, 109, .12); }
.opt:disabled { cursor: default; }
.line { min-height: 54px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border: 1.5px dashed var(--line); border-radius: 14px; }
.line.ok { border-color: #3fa66b; } .line.bad { border-color: #d0506d; }
.tiles { display: flex; flex-wrap: wrap; gap: 8px; }
.tile { padding: 8px 14px; border: 1px solid var(--line); border-radius: 12px; background: #fff; color: inherit; font: inherit; font-size: 17px; cursor: pointer; box-shadow: 0 1px 4px rgba(40, 30, 70, .12); transition: transform .15s; }
.tile:hover:not(:disabled) { transform: translateY(-2px); }
.hint { margin: 0; font-size: 13px; color: var(--muted); }
.pairs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.col { display: flex; flex-direction: column; gap: 8px; }
.typed { display: flex; flex-wrap: wrap; gap: 10px; }
.typed input { flex: 1; min-width: 200px; padding: 11px 14px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); color: inherit; font: inherit; font-size: 18px; }
.typed input:focus { outline: none; border-color: var(--gold); }
.typed input.ok { border-color: #3fa66b; } .typed input.bad { border-color: #d0506d; }
.good { margin: 0; color: #2f8a57; font-weight: 600; }
.fb { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 14px; line-height: 1.5; font-size: 14.5px; }
.fb.ok { background: rgba(63, 166, 107, .12); } .fb.bad { background: rgba(208, 80, 109, .1); }
.done { text-align: center; display: flex; flex-direction: column; gap: 6px; align-items: center; }
.done h3 { font-size: 18px; color: inherit; letter-spacing: 0; }
.score { margin: 0; font-size: 34px; font-weight: 800; }
.score span { font-size: 16px; color: var(--muted); font-weight: 600; }
.done p { margin: 0; color: var(--muted); }
</style>
