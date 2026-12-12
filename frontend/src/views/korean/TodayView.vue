<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { errText } from '@/lib/http'
import { CHECK_DEFAULT, CHECK_MAX, CHECK_MIN, checklistFor, clampCheckSize, snapshot } from '@/data/checklist'
import ExplainBox from '@/components/korean/ExplainBox.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import WeakSpotCard from '@/components/korean/WeakSpotCard.vue'
import LevelGoal from '@/components/korean/LevelGoal.vue'
import LightSwitch from '@/components/korean/LightSwitch.vue'
import TodayLong from '@/components/korean/TodayLong.vue'
import WeekGoalRing from '@/components/korean/WeekGoalRing.vue'
import WordsCheck, { type WordsCheckResult } from '@/components/korean/WordsCheck.vue'
import { askConfirm } from '@/composables/useConfirm'
import { useGrammarModal } from '@/composables/useGrammarModal'
import { usePersisted } from '@/composables/usePersisted'
import { withSeed } from '@/lib/seeded'
import { useQueryParam } from '@/composables/useQueryParam'
import { G } from '@/data/korean/grammar'
import { F } from '@/data/korean/render'
import { ruleTasks } from '@/data/korean/rule-tasks'
import { randomTasks, randomWords, type Task } from '@/data/korean/tasks'
import { dayKey, newRound, useProgressStore } from '@/stores/progress'
import { isChecklist, useTodaySetsStore, type SavedSet, type SetData, type SnapTask } from '@/stores/todaySets'
import { useToastStore } from '@/stores/toast'

const progress = useProgressStore()
const sets = useTodaySetsStore()
const toast = useToastStore()
const WORDS = 15
const TASKS = 25

type Tab = 'today' | 'list' | 'history'
/** Вкладка в адресе (?tab=list|history), «Сегодня» без параметра. */
const tab = useQueryParam<Tab>('tab', 'today', ['today', 'list', 'history'])

/** Набор на сегодня помним до конца дня (на этом устройстве): после обновления страницы он тот же, с теми же ответами. */
const STATE_KEY = 'today_state'
interface DayState {
  day: string
  words: ReturnType<typeof randomWords>
  gramId: string
  ruleItems: Task[]
  tasks: Task[]
  picked: Record<number, string>
  revealed: Record<number, boolean>
  checkResult: WordsCheckResult | null
  saved: boolean
}
function loadState(): DayState | null {
  try {
    const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null') as DayState | null
    const ok = s && s.day === dayKey() && Array.isArray(s.words) && Array.isArray(s.tasks) && Array.isArray(s.ruleItems) && G.some(g => g.id === s.gramId)
    return ok ? s : null
  } catch {
    return null
  }
}
const restored = loadState()
/** Набор дня задаётся датой: сколько ни обновляй страницу (и на другом устройстве), он тот же; в полночь меняется. «Новый набор» берёт настоящую случайность. */
const daily = restored ? null : withSeed(`today:${dayKey()}`, () => {
  const gram = pickGram()
  return {
    words: randomWords(WORDS, progress.data.settings.cats),
    tasks: randomTasks(TASKS, progress.data.settings.cats),
    gram,
    ruleItems: ruleTasks(gram),
  }
})

const words = ref(restored?.words ?? daily!.words)
const tasks = ref(restored?.tasks ?? daily!.tasks)
/** id задания → выбранный вариант (общий для заданий на правило и обычных) */
const picked = ref<Record<number, string>>(restored?.picked ?? {})
const revealed = ref<Record<number, boolean>>(restored?.revealed ?? {})

const gram = ref(restored ? G.find(g => g.id === restored.gramId)! : daily!.gram)
const ruleItems = ref<Task[]>(restored?.ruleItems ?? daily!.ruleItems)
function pickGram() {
  const list = G.filter(g => g.st === 'ok')
  return list[Math.floor(Math.random() * list.length)]!
}
const { open } = useGrammarModal()

const all = computed(() => [...ruleItems.value, ...tasks.value])
const done = computed(() => all.value.filter(t => t.id in picked.value).length)
const right = computed(() => all.value.filter(t => picked.value[t.id] === t.answer).length)
const tasksDone = computed(() => tasks.value.filter(t => t.id in picked.value).length)
const tasksRight = computed(() => tasks.value.filter(t => picked.value[t.id] === t.answer).length)

/* ---------- проверка слов ---------- */
const checking = ref(false)
const checkResult = ref<WordsCheckResult | null>(restored?.checkResult ?? null)
/** Блок «Слова дня» можно свернуть целиком; после «Закрепить слова» он сворачивается сам, открыть можно кнопкой. */
const wordsHidden = usePersisted('today_words_hidden', false, v => typeof v === 'boolean')
function onChecked(r: WordsCheckResult) {
  checkResult.value = r
  checking.value = false
  wordsHidden.value = true
}

/* ---------- ответы и новый набор ---------- */
/** Номер занятия для отчёта: набор дня один на день (обновление страницы его не дробит), «Новые задания» начинают следующее. */
let round = 'today-' + dayKey()
const saved = ref(restored?.saved ?? false)
function answer(id: number, option: string) {
  if (id in picked.value) return
  picked.value = { ...picked.value, [id]: option }
  saved.value = false
  const t = all.value.find(x => x.id === id)
  if (t) progress.record({ word: t.word, ok: option === t.answer, source: 'today', detail: { q: `${t.title}: ${t.prompt}`, a: t.answer, y: option === t.answer ? undefined : option, r: round } })
}
function newTasks() {
  round = newRound()
  tasks.value = randomTasks(TASKS, progress.data.settings.cats)
  picked.value = Object.fromEntries(Object.entries(picked.value).filter(([id]) => ruleItems.value.some(t => t.id === Number(id))))
  saved.value = false
}
function newAll() {
  words.value = randomWords(WORDS, progress.data.settings.cats)
  gram.value = pickGram()
  ruleItems.value = ruleTasks(gram.value)
  revealed.value = {}
  picked.value = {}
  checking.value = false
  checkResult.value = null
  saved.value = false
  tasks.value = randomTasks(TASKS, progress.data.settings.cats)
}
watch([words, tasks, picked, revealed, ruleItems, gram, checkResult, saved], () => {
  const s: DayState = { day: dayKey(), words: words.value, gramId: gram.value.id, ruleItems: ruleItems.value, tasks: tasks.value, picked: picked.value, revealed: revealed.value, checkResult: checkResult.value, saved: saved.value }
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(s))
  } catch {
    /* без хранилища набор просто не переживёт обновление */
  }
}, { deep: true, immediate: true })
/** Все задания дня выполнены: страница говорит «на сегодня всё», а «Новый набор» появляется для повторного прохода. */
const finished = computed(() => all.value.length > 0 && done.value === all.value.length)
const toggle = (n: number) => (revealed.value = { ...revealed.value, [n]: !revealed.value[n] })

/* ---------- проверить и сохранить ---------- */
const owner = computed(() => progress.unlocked && !progress.isGuest)
const showMissing = ref(false)
const saving = ref(false)
const snap = (t: Task): SnapTask => ({ title: t.title, prompt: t.prompt, hint: t.hint, options: t.options, answer: t.answer, picked: picked.value[t.id] ?? null, kind: t.kind })

async function checkAndSave() {
  if (saving.value || saved.value) return
  const missing = all.value.length - done.value
  showMissing.value = missing > 0
  if (missing > 0) {
    const yes = await askConfirm({ title: `Не выполнено заданий: ${missing}`, text: 'Можно вернуться и доделать, а можно сохранить набор как есть: пустые задания будут считаться неотвеченными.', ok: 'Сохранить как есть', cancel: 'Доделать' })
    if (!yes) return
  }
  saving.value = true
  try {
    await sets.save(dayKey(), right.value, all.value.length, {
      words: words.value.map(w => ({ k: w.k, r: w.r, t: w.t })),
      rule: { id: gram.value.id, ko: gram.value.ko, ru: gram.value.ru },
      ruleTasks: ruleItems.value.map(snap),
      tasks: tasks.value.map(snap),
      check: checkResult.value,
    })
    saved.value = true
    toast.ok('Набор проверен и сохранён в истории')
  } catch (e) {
    toast.error(errText(e))
  } finally {
    saving.value = false
  }
}

/* ---------- ответы из истории ---------- */
/**
 * Ответы набора дня хранятся на этом устройстве. Если набор прошли на другом (или данные браузера стёрлись), страница показывала бы его пустым,
 * хотя он уже лежит в «Истории»: берём ответы оттуда, когда это тот же набор (те же задания в том же порядке).
 */
async function restoreFromSaved() {
  if (saved.value) return
  try {
    if (!sets.loaded) await sets.load()
  } catch {
    return
  }
  const day = dayKey()
  const mine = [...ruleItems.value, ...tasks.value]
  const hit = [...sets.items]
    .filter(x => x.day === day && x.data && !isChecklist(x.data))
    .sort((a, b) => b.created - a.created)
    .find(x => {
      const d = tasksOf(x)
      const list = [...d.ruleTasks, ...d.tasks]
      return list.length === mine.length && list.every((t, i) => t.prompt === mine[i]!.prompt && t.answer === mine[i]!.answer)
    })
  if (!hit) return
  const list = [...tasksOf(hit).ruleTasks, ...tasksOf(hit).tasks]
  const got: Record<number, string> = {}
  list.forEach((t, i) => t.picked !== null && (got[mine[i]!.id] = t.picked))
  if (Object.keys(got).length < done.value) return
  picked.value = got
  if (!checkResult.value && tasksOf(hit).check) checkResult.value = tasksOf(hit).check
  saved.value = true
  toast.ok('Ответы за сегодня взяты из истории')
}
watch(owner, o => o && void restoreFromSaved(), { immediate: true })

/* ---------- чек-лист на день ---------- */
const today = dayKey()
/** Сколько пунктов в чек-листе (от 5): помним на этом устройстве. */
const SIZE_KEY = 'check_size'
function readSize() {
  try {
    return clampCheckSize(Number(localStorage.getItem(SIZE_KEY)) || CHECK_DEFAULT)
  } catch {
    return CHECK_DEFAULT
  }
}
const checkSize = ref(readSize())
const sizeText = ref(String(checkSize.value))
const sizeNote = ref('')
function setSize(raw: number) {
  const want = Math.round(raw)
  const n = clampCheckSize(want)
  sizeNote.value = want > CHECK_MAX ? `Больше ${CHECK_MAX} не набирается: столько разных игр и дел есть, а одна игра в списке встречается один раз.` : want < CHECK_MIN ? `Меньше ${CHECK_MIN} не бывает.` : ''
  checkSize.value = n
  sizeText.value = String(n)
  listSaved.value = false
  try {
    localStorage.setItem(SIZE_KEY, String(n))
  } catch {
    /* без хранилища размер не запомнится */
  }
}
const items = computed(() => checklistFor(today, checkSize.value))
/** Вручную отмеченные пункты: помним до закрытия вкладки браузера; чужой день не берём. */
const ticks = usePersisted<{ day: string; ids: string[] }>('check_ticks', { day: today, ids: [] }, v => (v as { day?: string })?.day === today)
const ticked = (id: string) => ticks.value.ids.includes(id)
function tick(id: string) {
  ticks.value = { day: today, ids: ticked(id) ? ticks.value.ids.filter(x => x !== id) : [...ticks.value.ids, id] }
  listSaved.value = false
}
const snaps = computed(() => snapshot(items.value, progress.data.log, today, ticks.value.ids))
const listDone = computed(() => snaps.value.filter(s => s.done).length)
const listSaved = ref(false)
const listSaving = ref(false)
async function saveList() {
  listSaving.value = true
  try {
    if (!sets.loaded) await sets.load()
    // за один день храним один чек-лист: старый заменяем новым
    for (const old of sets.items.filter(s => s.day === today && isChecklist(s.data))) await sets.remove(old.id)
    await sets.save(today, listDone.value, items.value.length, { list: snaps.value })
    listSaved.value = true
    toast.ok('Чек-лист сохранён в истории')
  } catch (e) {
    toast.error(errText(e))
  } finally {
    listSaving.value = false
  }
}

/* ---------- история ---------- */
const openId = ref<string | null>(null)
async function loadHistory() {
  if (!owner.value) return
  try {
    await sets.load()
  } catch (e) {
    toast.error(errText(e))
  }
}
function showHistory() {
  tab.value = 'history'
}
onMounted(() => tab.value === 'history' && void loadHistory())

/** Тестовая сборка для бота-игрока (docs/bot.md, `NUXT_PUBLIC_TEST_HOOKS=1`): все задания дня по порядку на экране (сначала правило, потом слова) и счётчики. В боевой сборке крючка нет. */
const testHooks = !!useRuntimeConfig().public.testHooks
onMounted(() => {
  if (!testHooks) return
  ;(window as unknown as { __todayProbe?: unknown }).__todayProbe = {
    tasks: () => JSON.parse(JSON.stringify(all.value.map(t => ({ id: t.id, options: t.options, answer: t.answer, picked: picked.value[t.id] ?? null })))) as unknown,
    state: () => ({ done: done.value, right: right.value, total: all.value.length }),
  }
})
onBeforeUnmount(() => {
  if (testHooks) delete (window as unknown as { __todayProbe?: unknown }).__todayProbe
})
watch(tab, t => t === 'history' && void loadHistory())

const dateLabel = (d: string) => new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d + 'T12:00:00'))
const timeLabel = (t: number) => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
async function removeSet(s: SavedSet) {
  const yes = await askConfirm({ title: 'Удалить сохранённый набор?', text: `${dateLabel(s.day)}, ${s.right} из ${s.total}. Это нельзя отменить.`, ok: 'Удалить', danger: true })
  if (!yes) return
  try {
    await sets.remove(s.id)
    toast.ok('Набор удалён')
  } catch (e) {
    toast.error(errText(e))
  }
}
/** Снимок набора заданий (запись не чек-лист). */
function tasksOf(s: SavedSet) {
  return s.data as SetData
}
const markOf = (t: SnapTask) => (t.picked === null ? 'skip' : t.picked === t.answer ? 'ok' : 'bad')
</script>

<template>
  <div class="wrap today-page" :class="{ 'td-list': tab === 'list' }">
    <SectionHead id="today" />
    <!-- Юна на «Чек-листе» зафиксирована справа (в body: у стеклянной панели есть размытие, внутри неё fixed «прилипает») -->
    <Teleport to="body">
    </Teleport>
    <div class="fcb td-bar">
      <button v-if="finished" @click="tab = 'today'; newAll()"><Icon name="dice" /> Новый набор на сегодня</button>
      <span class="td-tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'today'" :class="{ on: tab === 'today' }" @click="tab = 'today'">Сегодня</button>
        <button role="tab" :aria-selected="tab === 'list'" :class="{ on: tab === 'list' }" @click="tab = 'list'">Чек-лист</button>
        <button role="tab" :aria-selected="tab === 'history'" :class="{ on: tab === 'history' }" @click="showHistory">История</button>
      </span>
    </div>

    <template v-if="tab === 'today' && saved">
      <div class="td-fin" role="status">
        <b>Набор проверен и сохранён.</b> Верно {{ right }} из {{ all.length }}. Он лежит во вкладке <a href="#" @click.prevent="showHistory">«История»</a>.
      </div>
      <div class="td-end-one"><button type="button" @click="newAll()">Новые задания</button></div>
    </template>

    <template v-else-if="tab === 'today'">
      <WeekGoalRing />
      <LevelGoal />
      <LightSwitch class="td-light" />
      <WeakSpotCard />
      <div v-if="finished" class="td-fin" role="status">
        <b>На сегодня всё закончено.</b> Верно {{ right }} из {{ all.length }}. Хочешь ещё раз — нажми «Новый набор на сегодня» сверху.
      </div>
      <h2 class="today-h">Правило дня</h2>
      <button class="gc today-gram" @click="open(gram.id)">
        <h3 v-html="F(gram.ko)"></h3>
        <div class="rn">{{ gram.ru }}</div>
        <div class="d">{{ gram.d }} · открыть объяснение</div>
      </button>

      <template v-if="ruleItems.length">
        <h2 class="today-h">Задание на правило <small>{{ ruleItems.filter(t => t.id in picked).length }} из {{ ruleItems.length }}</small></h2>
        <ol class="tasks">
          <li v-for="(t, i) in ruleItems" :key="t.id" class="task" :class="{ done: t.id in picked, missing: showMissing && !(t.id in picked) }">
            <div class="task-top"><span class="num">{{ i + 1 }}</span>{{ t.title }}</div>
            <div class="task-q ko">{{ t.prompt }}</div>
            <div v-if="t.hint" class="task-hint">{{ t.hint }}</div>
            <div class="opts">
              <button v-for="o in t.options" :key="o" class="opt" :class="{ ok: t.id in picked && o === t.answer, bad: picked[t.id] === o && o !== t.answer }" :disabled="t.id in picked" @click="answer(t.id, o)">{{ o }}</button>
            </div>
            <ExplainBox v-if="t.id in picked && picked[t.id] !== t.answer" :task="t" :picked="picked[t.id]!" />
          </li>
        </ol>
      </template>

      <TodayLong />

      <h2 class="today-h">
        Слова дня <small v-if="!wordsHidden">нажми на слово — увидишь перевод</small>
        <button type="button" class="plain td-fold" :aria-expanded="!wordsHidden" @click="wordsHidden = !wordsHidden">{{ wordsHidden ? 'Показать' : 'Скрыть' }}</button>
      </h2>
      <template v-if="!wordsHidden">
      <div class="tw">
        <!-- карточка переворачивается на месте: спереди слово и «?», сзади перевод и пример -->
        <button v-for="w in words" :key="w.n" type="button" class="tw-flip" :class="{ open: revealed[w.n] }" :aria-pressed="!!revealed[w.n]" @click="toggle(w.n)">
          <span class="tw-in">
            <span class="tw-card tw-front" :aria-hidden="!!revealed[w.n]">
              <span class="k">{{ w.k }}</span>
              <span class="rd">{{ w.r }}</span>
              <span class="hint">?</span>
            </span>
            <span class="tw-card tw-back" :aria-hidden="!revealed[w.n]">
              <span class="k">{{ w.k }}</span>
              <span class="rd">{{ w.r }}</span>
              <span class="tr">{{ w.t }}</span>
              <span class="se">{{ w.s }}</span>
            </span>
          </span>
        </button>
      </div>
      <div class="fcb">
        <button v-if="!checking" title="Три игры подряд на словах дня: пары, перевод, предложения. Слова остаются на странице" @click="checking = true">{{ checkResult ? '✓ Слова закреплены · ещё раз' : '✓ Закрепить слова' }}</button>
        <button class="plain" @click="words = randomWords(WORDS, progress.data.settings.cats); revealed = {}; checkResult = null; checking = false">Другие слова</button>
      </div>
      <WordsCheck v-if="checking" :key="words.map(w => w.n).join()" :words="words" @done="onChecked" @cancel="checking = false" />
      <p v-else-if="checkResult" class="td-res">
        Пары без ошибок: {{ checkResult.pairs.right }} из {{ checkResult.pairs.total }} · перевод: {{ checkResult.quiz.right }} из {{ checkResult.quiz.total }}<template v-if="checkResult.build.total"> · предложения: {{ checkResult.build.right }} из {{ checkResult.build.total }}</template>
      </p>
      </template>
      <p v-else-if="checkResult" class="td-res">
        Слова закреплены: пары {{ checkResult.pairs.right }}/{{ checkResult.pairs.total }} · перевод {{ checkResult.quiz.right }}/{{ checkResult.quiz.total }}<template v-if="checkResult.build.total"> · предложения {{ checkResult.build.right }}/{{ checkResult.build.total }}</template>
      </p>

      <h2 class="today-h">
        Задания
        <small>{{ tasksDone }} из {{ tasks.length }} · верно {{ tasksRight }}</small>
      </h2>
      <ol class="tasks">
        <li v-for="(t, i) in tasks" :key="t.id" class="task" :class="{ done: t.id in picked, missing: showMissing && !(t.id in picked) }">
          <div class="task-top"><span class="num">{{ i + 1 }}</span>{{ t.title }}</div>
          <div class="task-q" :class="{ ko: t.kind !== 'back' }">{{ t.prompt }}</div>
          <div v-if="t.hint" class="task-hint">{{ t.hint }}</div>
          <div class="opts">
            <button v-for="o in t.options" :key="o" class="opt" :class="{ ok: t.id in picked && o === t.answer, bad: picked[t.id] === o && o !== t.answer }" :disabled="t.id in picked" @click="answer(t.id, o)">{{ o }}</button>
          </div>
          <ExplainBox v-if="t.id in picked && picked[t.id] !== t.answer" :task="t" :picked="picked[t.id]!" />
        </li>
      </ol>

      <div class="today-end">
        <b v-if="done === all.length">Всё выполнено! {{ right }} из {{ all.length }}.</b>
        <b v-else>Выполнено {{ done }} из {{ all.length }}, верно {{ right }}.</b>
        <button v-if="owner" :disabled="saving || saved" @click="checkAndSave">{{ saving ? 'Сохраняю…' : saved ? '✓ Сохранено в историю' : 'Проверить и сохранить' }}</button>
        <button class="plain" @click="newTasks">Другие задания</button>
      </div>
      <p v-if="!owner" class="td-res">Сохранять наборы в историю может только владелец.</p>
      <p v-else-if="saved" class="td-res">Набор лежит во вкладке <a href="#" @click.prevent="showHistory">«История»</a>.</p>
    </template>

    <template v-else-if="tab === 'list'">
      <div class="cl-panel">
        <div class="cl-head">
          <div>
            <h2 class="today-h">Чек-лист на сегодня</h2>
            <p class="td-res">Набор меняется каждый день. Ответы считаются сами, пункт без счётчика отметь галочкой.</p>
            <div class="cl-size">
              <label>Пунктов:
                <button type="button" class="plain" aria-label="Меньше" @click="setSize(checkSize - 1)">−</button>
                <input v-model="sizeText" type="number" inputmode="numeric" :min="CHECK_MIN" :max="CHECK_MAX" @change="setSize(Number(sizeText))" @keydown.enter="setSize(Number(sizeText))" />
                <button type="button" class="plain" aria-label="Больше" @click="setSize(checkSize + 1)">+</button>
              </label>
              <small>от {{ CHECK_MIN }} до {{ CHECK_MAX }}: в каждом пункте своя игра, 15–50 ответов</small>
            </div>
            <p v-if="sizeNote" class="td-res">{{ sizeNote }}</p>
          </div>
          <div class="cl-prog" :aria-label="`Сделано ${listDone} из ${items.length}`">
            <b>{{ listDone }} из {{ items.length }}</b>
            <span class="cl-bar"><i :style="{ width: (items.length ? (listDone / items.length) * 100 : 0) + '%' }"></i></span>
          </div>
        </div>
        <div v-if="listDone === items.length" class="td-fin" role="status"><b>Чек-лист на сегодня закончен.</b> Завтра будет новый.</div>
        <ul class="cl">
          <li v-for="(it, i) in items" :key="it.id" :class="{ ok: snaps[i]!.done }">
            <input v-if="!it.source" type="checkbox" :checked="ticked(it.id)" :aria-label="it.text" @change="tick(it.id)" />
            <span v-else class="cl-mark">{{ snaps[i]!.done ? '✓' : '○' }}</span>
            <RouterLink :to="it.to">{{ it.text }}</RouterLink>
            <small v-if="it.source">{{ snaps[i]!.have }} из {{ it.goal }}</small>
          </li>
        </ul>
      <div class="today-end">
        <b v-if="listDone === items.length">Всё сделано!</b>
        <b v-else>Сделано {{ listDone }} из {{ items.length }}.</b>
        <button v-if="owner" :disabled="listSaving || listSaved" @click="saveList">{{ listSaving ? 'Сохраняю…' : listSaved ? '✓ Сохранено в историю' : 'Сохранить в историю' }}</button>
      </div>
      </div>
      <p v-if="!owner" class="td-res">Сохранять в историю может только владелец.</p>
    </template>

    <template v-else>
      <p v-if="!owner" class="cb-empty">История наборов доступна владельцу после входа по токену.</p>
      <p v-else-if="sets.loaded && !sets.items.length" class="cb-empty">Пока ничего не сохранено. Выполни задания или чек-лист и нажми «Сохранить».</p>
      <ul class="td-hist">
        <li v-for="s in sets.items" :key="s.id" class="td-set">
          <button class="td-sh" :aria-expanded="openId === s.id" @click="openId = openId === s.id ? null : s.id">
            <b>{{ dateLabel(s.day) }}</b>
            <span class="td-time">{{ timeLabel(s.created) }}</span>
            <span class="td-score" :class="{ full: s.right === s.total }">{{ s.right }} из {{ s.total }}</span>
            <span v-if="s.data && isChecklist(s.data)" class="td-rule">чек-лист</span>
            <span v-else-if="s.data?.rule" class="td-rule ko">{{ s.data.rule.ko }}</span>
          </button>
          <div v-if="openId === s.id && s.data && isChecklist(s.data)" class="td-body">
            <ul class="cl">
              <li v-for="(c, i) in s.data.list" :key="i" :class="{ ok: c.done }">
                <span class="cl-mark">{{ c.done ? '✓' : '○' }}</span>
                <RouterLink :to="c.to">{{ c.text }}</RouterLink>
                <small>{{ c.manual ? (c.done ? 'отмечено' : 'не отмечено') : `${c.have} из ${c.goal}` }}</small>
              </li>
            </ul>
            <button class="plain danger td-del" @click="removeSet(s)">Удалить запись</button>
          </div>
          <div v-else-if="openId === s.id && s.data" class="td-body">
            <p v-if="tasksOf(s).words.length" class="td-words"><span v-for="w in tasksOf(s).words" :key="w.k" :title="w.t" class="ko">{{ w.k }}</span></p>
            <p v-if="tasksOf(s).check" class="td-res">Слова закреплены: пары {{ tasksOf(s).check!.pairs.right }}/{{ tasksOf(s).check!.pairs.total }} · перевод {{ tasksOf(s).check!.quiz.right }}/{{ tasksOf(s).check!.quiz.total }}<template v-if="tasksOf(s).check!.build.total"> · предложения {{ tasksOf(s).check!.build.right }}/{{ tasksOf(s).check!.build.total }}</template></p>
            <p v-else class="td-res">Слова в этот раз не закрепляли.</p>
            <ol class="td-tasks">
              <li v-for="(t, i) in [...tasksOf(s).ruleTasks, ...tasksOf(s).tasks]" :key="i" :class="markOf(t)">
                <span class="ko">{{ t.prompt }}</span>
                <small v-if="t.hint">{{ t.hint }}</small>
                <span class="td-ans">
                  <template v-if="markOf(t) === 'ok'">✓ {{ t.answer }}</template>
                  <template v-else-if="markOf(t) === 'bad'">✗ {{ t.picked }} → {{ t.answer }}</template>
                  <template v-else>— не отвечено, верно: {{ t.answer }}</template>
                </span>
              </li>
            </ol>
            <button class="plain danger td-del" @click="removeSet(s)">Удалить набор</button>
          </div>
          <div v-else-if="openId === s.id" class="td-body"><p class="td-res">Подробности этого набора не читаются.</p></div>
        </li>
      </ul>
    </template>
  </div>
</template>

<style>
.study .td-bar { align-items: center; justify-content: space-between; }
.study .td-tabs { display: inline-flex; padding: 3px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
.study .fcb .td-tabs button { padding: 8px 18px; color: var(--ink); background: transparent; border: 0; border-radius: 11px; }
.study .fcb .td-tabs button.on { color: #fff; background: var(--gold); }
.study .task.missing { border-color: #b44634; }
.study .today-end button:disabled { opacity: .6; cursor: default; }
.study .td-res { margin: 10px 0 0; font-size: 14px; color: var(--muted); }
.study .td-hist { display: flex; flex-direction: column; gap: 10px; margin: 18px 0 0; padding: 0; list-style: none; }
.study .td-set { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; overflow: hidden; }
.study .td-sh { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; width: 100%; padding: 14px 18px; font: inherit; text-align: left; color: var(--ink); background: transparent; border: 0; cursor: pointer; }
.study .td-time { font-family: var(--mono); font-size: 12px; color: var(--muted); }
.study .td-score { margin-left: auto; padding: 2px 12px; font-size: 13px; font-weight: 700; color: var(--gold); background: var(--gold-soft); border-radius: 99px; }
.study .td-score.full { color: #fff; background: var(--gold); }
.study .td-rule { font-size: 14px; color: var(--muted); }
.study .td-body { padding: 0 18px 16px; }
.study .td-words { display: flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.study .td-words span { padding: 4px 10px; font-size: 16px; font-weight: 600; background: var(--gold-soft); border-radius: 99px; }
.study .td-tasks { display: flex; flex-direction: column; gap: 6px; margin: 12px 0; padding-left: 22px; font-size: 14px; }
.study .td-tasks li.ok { color: var(--ok, #3d8b5f); }
.study .td-tasks li.bad { color: #b44634; }
.study .td-tasks li.skip { color: var(--muted); }
.study .td-tasks .ko { display: block; font-size: 16px; font-weight: 600; color: var(--ink); }
.study .td-tasks small { display: block; color: var(--muted); }
.study .td-ans { display: block; }
.study .td-del { padding: 8px 16px; font: inherit; font-size: 13px; color: #b44634; background: transparent; border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
.study .cl { display: flex; flex-direction: column; gap: 8px; margin: 14px 0 0; padding: 0; list-style: none; }
.study .cl li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; padding: 12px 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 14px; }
.study .cl li.ok { border-color: var(--ok, #3d8b5f); }
.study .cl a { font-weight: 600; color: var(--ink); }
.study .cl small { margin-left: auto; color: var(--muted); }
.study .cl-mark { width: 16px; text-align: center; color: var(--muted); }
.study .cl li.ok .cl-mark { color: var(--ok, #3d8b5f); }

/* ===== «Сегодня» и «Чек-лист»: Юна (двигай здесь) ===== */
/* без стеклянной подложки и размытия: страница лежит прямо на фоне */
.study-shell.sky .study-main .wrap.today-page { background: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
.study .today-page { position: relative; }
.study .td-banner { --h: 200px; --right: 0px; --top: 37px;
  position: absolute; z-index: 0; top: var(--top); right: var(--right); height: var(--h); width: auto; max-width: 62%; object-fit: contain; object-position: right top;
  pointer-events: none; user-select: none; }
.study .today-page > :not(.td-banner) { position: relative; z-index: 1; }
.study .today-page > .page-head { border-bottom-color: transparent; }
.study .today-page > .td-bar { margin-bottom: 26px; }
.td-yuna { --h: min(82vh, 860px); --right: 14px; --bottom: 0px;
  position: fixed; right: var(--right); bottom: var(--bottom); height: var(--h); width: auto; z-index: 3; pointer-events: none; user-select: none; }
.study .cl-panel { padding: 22px 22px 18px; background: rgba(255, 255, 255, .45); border: 1px solid #fff; border-radius: 26px; }
.study .cl-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 14px; }
.study .cl-head .today-h { margin: 0; padding: 0; border: 0; }
.study .cl-size { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin-top: 10px; }
.study .cl-size label { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.study .cl-size input { width: 64px; padding: 6px 8px; font: inherit; text-align: center; color: var(--ink); background: rgba(255, 255, 255, .85); border: 1px solid var(--line); border-radius: 10px; }
.study .cl-size button { width: 34px; height: 34px; padding: 0; font: inherit; font-size: 18px; color: var(--ink); background: rgba(255, 255, 255, .85); border: 1px solid var(--line); border-radius: 10px; cursor: pointer; }
.study .cl-size small { color: var(--muted); }
.study .cl-prog { display: flex; align-items: center; gap: 12px; padding: 10px 16px; background: rgba(255, 255, 255, .7); border-radius: 99px; }
.study .cl-bar { width: 150px; height: 8px; background: rgba(150, 130, 230, .2); border-radius: 99px; overflow: hidden; }
.study .cl-bar i { display: block; height: 100%; background: var(--gold); border-radius: 99px; transition: width .3s; }
.study .cl li { align-items: center; padding: 14px 18px; border-radius: 99px; background: rgba(255, 255, 255, .75); }
.study .cl li a { flex: 1; }
@media (min-width: 1200px) { .study-shell.sky .study-main .wrap.today-page.td-list { padding-right: 320px; } }
@media (max-width: 1199px) { .td-yuna { display: none; } }
@media (max-width: 760px) { .study .td-banner { position: static; display: block; max-width: 100%; height: auto; margin: 0 0 10px auto; } .study .today-page > .td-bar { margin-bottom: 0; } }
.study .td-fold { margin-left: 12px; padding: 4px 14px; font: inherit; font-size: 12px; font-weight: 600; color: var(--ink); background: rgba(255, 255, 255, .75); border: 1px solid var(--line); border-radius: 99px; cursor: pointer; vertical-align: middle; }
.study .td-end-one { margin-top: 18px; }
.study .td-end-one button { padding: 12px 26px; font: inherit; font-weight: 700; color: #fff; background: var(--gold); border: 0; border-radius: 14px; cursor: pointer; }
</style>
