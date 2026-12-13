<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '@/components/Icon.vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import MarkStar from '@/components/korean/MarkStar.vue'
import PicCards from '@/components/korean/PicCards.vue'
import MatchGame from '@/components/korean/MatchGame.vue'
import { usePersisted } from '@/composables/usePersisted'
import { useRouter } from 'vue-router'
import { useQueryParam } from '@/composables/useQueryParam'
import { picUrl } from '@/data/korean/word-pics'
import { CATN, D } from '@/data/korean/words'
import { GROUP_LISTS, glyphOf, groupWords, hasStats } from '@/data/reviewGroups'
import { groupStats } from '@/data/review'
import ReviewStats from '@/components/korean/ReviewStats.vue'
import GroupIcon from '@/components/korean/GroupIcon.vue'
import FullHistory from '@/components/korean/FullHistory.vue'
import MoodAsk from '@/components/korean/MoodAsk.vue'
import LightSwitch from '@/components/korean/LightSwitch.vue'
import { SECTION_ICON, iconOf } from '@/lib/groupIcons'
import { STUDY } from '@/data/korean/study'
import { PAIR_SETS, SETS, pickRound, pool, shown, type TWord } from '@/data/korean/trainer'
import { NEW_NOTE, newToday, pickSession, type SessionCard } from '@/data/review'
import { burst, cascade, pop } from '@/lib/fx'
import { newRound, useProgressStore } from '@/stores/progress'
import { useExamStore } from '@/stores/exam'
import { useToastStore } from '@/stores/toast'
import { HOLD_DAYS } from '@/lib/srs'

const progress = useProgressStore()
const exam = useExamStore()
const toast = useToastStore()
/** Вкладка в адресе (`?tab=pics`): обычные карточки или «Картинки к словам». */
const tab = useQueryParam('tab', 'cards', ['cards', 'pics', 'stats'] as const)
const router = useRouter()
/** Из статистики: открыть повторение выбранной группы (один переход, чтобы вкладка и группа поменялись вместе). */
const pickGroup = (id: string) => void router.push({ query: { g: id } })
/* ---------- группа и режим в адресе: ?g=<группа>&m=match ---------- */
/** Группы: «all» (все слова), темы словаря, наборы по грамматике и предложения; пусто: группа ещё не выбрана, показан список групп. */
const GROUP_IDS = ['', 'all', ...Object.keys(CATN), ...SETS.map(x => x.id), ...PAIR_SETS.map(x => x.id)]
const group = useQueryParam('g', '', GROUP_IDS)
/** Режим внутри группы: карточки «Помню / Не помню» или «Соединить слова» (две колонки, как «Найди пару»). */
const mode = useQueryParam('m', 'cards', ['cards', 'match', 'full'] as const)
/** Группа для подбора слов: пусто = все слова. */
const cat = computed(() => (group.value === 'all' ? '' : group.value))
const open = ref(false)

/** Плитки списка групп: число слов, доля выученного и сколько пора повторить (у предложений статистики нет). */
const pickerLists = computed(() =>
  GROUP_LISTS.map(gl => ({
    title: gl.title,
    items: gl.items.map(g => {
      const st = hasStats(g.id) ? groupStats(progress.data, groupWords(g.id).map(w => w.k)) : null
      return { ...g, glyph: glyphOf(g.id), due: st?.due ?? 0, pct: st && st.total ? Math.round((st.known / st.total) * 100) : null }
    }),
  })),
)
const groupName = computed(() => GROUP_LISTS.flatMap(g => g.items).find(g => g.id === group.value)?.name ?? '')

/* ---------- порция: сколько слов за раз и сколько новых в день (числа вводит владелец, помнятся в браузере) ---------- */
const SIZE_KEY = 'rv_size'
const NEW_KEY = 'rv_new'
const size = ref(10)
const newMax = ref(5)
const clamp = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.round(Number(v))
  return Number.isFinite(n) && v !== '' && v !== null ? Math.min(max, Math.max(min, n)) : d
}
function saveNums() {
  size.value = clamp(size.value, 1, 50, 10)
  newMax.value = clamp(newMax.value, 0, 50, 5)
  try {
    localStorage.setItem(SIZE_KEY, String(size.value))
    localStorage.setItem(NEW_KEY, String(newMax.value))
  } catch {
    /* без хранилища числа просто не запомнятся */
  }
  if (mode.value !== 'cards') startMatch()
  else start()
}

/* ---------- «Соединить слова»: раунд из слов группы, та же игра, что «Найди пару» ---------- */
const matchWords = ref<TWord[]>([])
const matchId = ref(0)
/** Чтение русскими буквами под корейским словом: та же галочка и то же запоминание, что в «Найди пару» */
const showReading = usePersisted('tr_reading', true, v => typeof v === 'boolean')
/** «Наоборот»: спереди перевод, нужно вспомнить корейское слово (только у слов, у предложений и форм направление одно). */
const rev = usePersisted('rv_rev', false, v => typeof v === 'boolean')
const hasReading = computed(() => matchWords.value.some(w => w.r))
/* «Полная проверка»: весь список группы частями по 20 слов, в конце итог */
const PART = 20
type Res = { ok: TWord[]; wrong: TWord[]; skipped: TWord[] }
const fullParts = ref<TWord[][]>([])
const fullIdx = ref(0)
const fullRes = ref<Res>({ ok: [], wrong: [], skipped: [] })
const fullFinished = ref(false)
/** повтор только слабых слов: в историю группы не пишется (там только полные проверки) */
let fullRetry = false
/** корейская запись → русская подпись, для сохранённых проверок */
const labelOf = computed(() => new Map(pool(cat.value).map(w => [w.k, shown(w)] as const)))
const fmtAt = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
/** сохранённые проверки выбранной группы, новые сверху */
const showHist = ref(false)
const history = computed(() => exam.fullChecks[group.value] ?? [])
function startMatch(words?: TWord[]) {
  matchWords.value = words ?? pickRound(pool(cat.value), mode.value === 'full' ? Infinity : Math.max(2, Math.min(size.value, 12)))
  if (mode.value === 'full') {
    const all = matchWords.value
    const parts: TWord[][] = []
    for (let i = 0; i < all.length; i += PART) parts.push(all.slice(i, i + PART))
    // хвост из одного слова присоединяем к предыдущей части: одну карточку не соединить
    if (parts.length > 1 && parts[parts.length - 1]!.length < 2) parts[parts.length - 2]!.push(...parts.pop()!)
    fullParts.value = parts
    fullIdx.value = 0
    fullRes.value = { ok: [], wrong: [], skipped: [] }
    fullFinished.value = false
    fullRetry = !!words
  }
  matchId.value++
}
function nextPart(r: Res) {
  fullRes.value = { ok: [...fullRes.value.ok, ...r.ok], wrong: [...fullRes.value.wrong, ...r.wrong], skipped: [...fullRes.value.skipped, ...r.skipped] }
  if (fullIdx.value + 1 < fullParts.value.length) fullIdx.value++
  else {
    fullFinished.value = true
    const r = fullRes.value
    if (!fullRetry && group.value) void exam.saveFull(group.value, { ok: r.ok.map(w => w.k), skipped: r.skipped.map(w => w.k), wrong: r.wrong.map(w => w.k) })
  }
}
const lastPart = computed(() => fullIdx.value + 1 >= fullParts.value.length)
/** Что повторять после итога: ошибки и «не знаю» */
const toRepeat = computed(() => [...fullRes.value.wrong, ...fullRes.value.skipped])

/* ---------- раунд ---------- */
/** Очередь карточек: первая на экране. «Не помню» возвращает карточку в очередь через несколько штук, раунд идёт, пока очередь не опустеет. */
const queue = ref<SessionCard[]>([])
const total = ref(0)
/** сколько карточек вспомнилось с первого показа */
const firstTry = ref(0)
/** каких карточек в раунде сколько: пора повторить, новые, закрепление */
const parts = ref({ due: 0, new: 0, extra: 0 })
/** меняется на каждой карточке: по нему новая карточка появляется лицом, без вращения */
const step = ref(0)
/** через сколько карточек возвращается та, что не вспомнилась */
const BACK_AFTER = 3
let answered = new Set<string>()
let round = ''

const card = computed(() => queue.value[0])
const finished = computed(() => total.value > 0 && !queue.value.length)
const idOf = (c: SessionCard) => `${c.word.n}:${c.word.k}`
/** сколько разных карточек ещё не вспомнили */
const left = computed(() => new Set(queue.value.map(idOf)).size)
const done = computed(() => total.value - left.value)

/** Те же группы, что в «Найди пару»: наборы по грамматике и предложения берутся из `trainer.ts`, темы словаря из слов для заданий (`STUDY`). */
const isSet = (c: string) => SETS.some(s => s.id === c) || PAIR_SETS.some(s => s.id === c)
const DICT = new Set(D.map(d => d.k))
/** звёздочка «отметить слово» только у слов словаря (у предложений и форм её нет, даже если фраза есть и в словаре) */
/** Звёздочка «важное» у слов, но не у предложений: ни у наборов «Предложения», ни у «Вопросительных предложений» (оно может совпасть со словом словаря, как `직업이 뭐예요?`). */
const canMark = computed(() => !!card.value && !PAIR_SETS.some(s => s.id === cat.value) && cat.value !== 'qsent' && DICT.has(card.value.word.k))
/** лицо карточки: у вопросительных предложений предложение с пропуском */
const frontKo = computed(() => (card.value ? ((card.value.word as { blank?: string }).blank ?? card.value.word.k) : ''))
/** включён ли «наоборот» для текущей группы */
const revOn = computed(() => rev.value && !isSet(cat.value))
/** что на лицевой стороне: корейское слово или (в «наоборот») его перевод */
const front = computed(() => (revOn.value && card.value ? card.value.word.t : frontKo.value))
/** длинное (предложение) пишется мельче, чтобы помещалось на карточке */
const long = computed(() => isSet(cat.value) && front.value.length > 8)
/** картинка слова на карточке (только у слов, для которых она есть; у предложений и форм нет) */
const pic = computed(() => (card.value && !isSet(cat.value) ? picUrl(card.value.word.k) : ''))
const KIND = { due: 'пора повторить', new: 'новое слово', extra: 'закрепление' } as const

const flipEl = ref<HTMLElement>()
const countEl = ref<HTMLElement>()
const deckEl = ref<HTMLElement>()
/** Новая карточка выезжает, как задания в тренажёрах (`lib/fx.ts`; при «уменьшить движение» появляется сразу). */
const enter = () => void nextTick(() => flipEl.value && cascade([flipEl.value]))

function start() {
  const cards = isSet(cat.value) ? pool(cat.value) : cat.value ? STUDY.filter(d => d.c.includes(cat.value)) : STUDY
  const q = pickSession(cards, progress.data, { size: size.value, newLeft: progress.light ? 0 : newMax.value - newToday(progress.data) })
  queue.value = q
  total.value = q.length
  firstTry.value = 0
  parts.value = { due: q.filter(c => c.kind === 'due').length, new: q.filter(c => c.kind === 'new').length, extra: q.filter(c => c.kind === 'extra').length }
  answered = new Set()
  round = newRound()
  open.value = false
  step.value++
  enter()
  pop(countEl.value)
}

/** Ответ после переворота. В прогресс идёт только первый ответ по карточке за раунд: вернувшаяся карточка очков не меняет. */
function answer(ok: boolean, hard = false) {
  const c = card.value
  if (!c || !open.value) return
  const id = idOf(c)
  if (!answered.has(id)) {
    answered.add(id)
    if (ok) firstTry.value++
    progress.record({
      word: c.key,
      ok,
      hard: ok && hard,
      source: 'review',
      mode: revOn.value ? 'cards-rev' : 'cards',
      detail: { q: front.value, a: revOn.value ? c.word.k : c.word.t, y: ok ? (hard ? 'трудно' : undefined) : 'не помню', n: c.kind === 'new' ? NEW_NOTE : undefined, r: round },
    })
  }
  const rest = queue.value.slice(1)
  if (!ok) rest.splice(Math.min(BACK_AFTER, rest.length), 0, c)
  queue.value = rest
  open.value = false
  step.value++
  pop(countEl.value)
  if (rest.length) return enter()
  void nextTick(() => {
    const r = deckEl.value?.getBoundingClientRect()
    if (r) burst(r.left + r.width / 2, r.top + r.height / 2, 26)
  })
}

/** Слова, которые сейчас убраны из повторения («знаю точно»). */
const heldKeys = computed(() => Object.entries(progress.data.words).filter(([, w]) => w.hold && w.hold > Date.now()).map(([k]) => k))
function releaseAll() {
  for (const k of heldKeys.value) progress.holdWord(k, true)
  toast.ok('Слова вернулись в повторение')
}

/** «Знаю на самом деле»: слово на `HOLD_DAYS` дней уходит из повторения, карточка закрывается без ответа. */
function know() {
  const c = card.value
  if (!c?.key || !open.value) return
  progress.holdWord(c.key)
  toast.ok(`Слово убрано из повторения на ${HOLD_DAYS} дней`)
  answered.add(idOf(c))
  firstTry.value++
  queue.value = queue.value.slice(1)
  open.value = false
  step.value++
  pop(countEl.value)
  if (queue.value.length) enter()
}

function onKey(e: KeyboardEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tab.value !== 'cards' || !group.value || mode.value !== 'cards') return
  if (tag === 'SELECT' || tag === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return
  if (finished.value) {
    if (e.key === 'Enter') start()
    return
  }
  if (e.key === ' ') {
    e.preventDefault()
    open.value = !open.value
  }
  if (e.key === 'Enter') open.value = true
  if (e.key === '1') answer(true)
  if (e.key === '2') answer(false)
  if (e.key === '3') answer(true, true)
}
onMounted(() => {
  try {
    size.value = clamp(localStorage.getItem(SIZE_KEY), 1, 50, 10)
    newMax.value = clamp(localStorage.getItem(NEW_KEY), 0, 50, 5)
  } catch {
    /* хранилища нет: остаются 10 и 5 */
  }
  if (group.value) mode.value !== 'cards' ? startMatch() : start()
  void exam.loadFull()
  document.addEventListener('keydown', onKey)
})
// выбрали группу или сменили режим: собираем раунд заново
watch([group, mode], () => {
  if (!group.value) return
  if (mode.value !== 'cards') startMatch()
  else start()
})
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="wrap review-page">
    <SectionHead id="review" />
    <div class="rv-tabs" role="tablist" aria-label="Режим повторения">
      <button type="button" role="tab" class="chip" :class="{ on: tab === 'cards' }" :aria-selected="tab === 'cards'" @click="tab = 'cards'">Карточки</button>
      <button type="button" role="tab" class="chip" :class="{ on: tab === 'pics' }" :aria-selected="tab === 'pics'" @click="tab = 'pics'">Картинки</button>
      <button type="button" role="tab" class="chip" :class="{ on: tab === 'stats' }" :aria-selected="tab === 'stats'" @click="tab = 'stats'">Статистика</button>
    </div>
    <PicCards v-if="tab === 'pics'" />
    <ReviewStats v-else-if="tab === 'stats'" @pick="pickGroup" />
    <template v-else>
    <!-- список групп: маленькие карточки, нажатие открывает повторение только этой группы -->
    <div v-if="!group" class="rv-groups">
      <p class="rv-pick">Выбери группу слов: повторение пойдёт только по ней.</p>
      <section v-for="gl in pickerLists" :key="gl.title" class="rv-gsec">
        <h3><span class="rv-sico"><GroupIcon :name="SECTION_ICON[gl.title] ?? 'folder'" /></span>{{ gl.title }}</h3>
        <div class="rv-ggrid">
          <button v-for="g in gl.items" :key="g.id" type="button" class="rv-gcard" :data-group="g.id" :style="{ '--p': (g.pct ? Math.max(g.pct, 4) : 0) + '%' }" @click="group = g.id">
            <span class="rv-gico"><GroupIcon :name="iconOf(g.id)" /></span>
            <span class="rv-gwm"><GroupIcon :name="iconOf(g.id)" /></span>
            <span v-if="g.due" class="rv-gdue">пора {{ g.due }}</span>
            <span class="rv-gt"><span class="rv-gw ko">{{ g.glyph }}</span><b>{{ g.name }}</b></span>
            <span class="rv-gfoot">
              <small>{{ g.n }} слов<template v-if="g.pct !== null"> · {{ g.pct }}%</template></small>
              <i v-if="g.pct !== null" class="rv-gbar"><u></u></i>
            </span>
          </button>
        </div>
      </section>
    </div>
    <template v-else>
    <div class="rv-bar">
      <button type="button" class="chip rv-back-btn" @click="group = ''">← Все группы</button>
      <b class="rv-gname">{{ groupName }}</b>
      <div class="rv-modes" role="tablist" aria-label="Что делать с группой">
        <button type="button" role="tab" class="chip" :class="{ on: mode === 'cards' }" :aria-selected="mode === 'cards'" @click="mode = 'cards'">Карточки</button>
        <button type="button" role="tab" class="chip" :class="{ on: mode === 'match' }" :aria-selected="mode === 'match'" @click="mode = 'match'">Соединить слова</button>
        <button type="button" role="tab" class="chip" :class="{ on: mode === 'full' }" :aria-selected="mode === 'full'" @click="mode = 'full'">Полная проверка</button>
        <button type="button" class="chip" @click="showHist = true">История прохождений</button>
      </div>
    </div>
    <FullHistory v-if="showHist" :title="groupName" :checks="history" :labels="labelOf" @close="showHist = false" />
    <div class="fcb rv-opts">
      <label v-if="mode !== 'full'" class="rv-num">Слов за раз <input v-model="size" type="number" min="1" max="50" inputmode="numeric" @change="saveNums" /></label>
      <label v-if="mode !== 'cards' && hasReading" class="rv-chk"><input v-model="showReading" type="checkbox" /> показывать чтение</label>
      <label v-if="mode === 'cards' && !isSet(cat)" class="rv-chk"><input v-model="rev" type="checkbox" /> наоборот: русский → корейский</label>
      <LightSwitch v-if="mode === 'cards'" />
      <label v-if="mode === 'cards'" class="rv-num">Новых в день <input v-model="newMax" type="number" min="0" max="50" inputmode="numeric" @change="saveNums" /></label>
    </div>
    <div v-if="mode !== 'cards'" class="rv-match">
      <p v-if="matchWords.length < 2" class="rv-pick">В этой группе мало слов для соединения.</p>
      <template v-else-if="mode === 'full'">
        <div v-if="fullFinished" class="rv-sum">
          <h3>Итог: {{ matchWords.length }} слов</h3>
          <div class="rv-sum-grid">
            <div class="rv-sum-box ok"><b>{{ fullRes.ok.length }}</b><span>правильно</span></div>
            <div class="rv-sum-box skip"><b>{{ fullRes.skipped.length }}</b><span>не знаю</span></div>
            <div class="rv-sum-box bad"><b>{{ fullRes.wrong.length }}</b><span>неверно</span></div>
          </div>
          <details v-if="fullRes.skipped.length" open><summary>Не знаю ({{ fullRes.skipped.length }})</summary>
            <ul><li v-for="w in fullRes.skipped" :key="w.n"><span class="ko">{{ w.k }}</span> — {{ shown(w) }}</li></ul></details>
          <details v-if="fullRes.wrong.length" open><summary>Неверно ({{ fullRes.wrong.length }})</summary>
            <ul><li v-for="w in fullRes.wrong" :key="w.n"><span class="ko">{{ w.k }}</span> — {{ shown(w) }}</li></ul></details>
          <details v-if="fullRes.ok.length"><summary>Правильно ({{ fullRes.ok.length }})</summary>
            <ul><li v-for="w in fullRes.ok" :key="w.n"><span class="ko">{{ w.k }}</span> — {{ shown(w) }}</li></ul></details>
          <div class="rv-sum-act">
            <button v-if="toRepeat.length > 1" type="button" class="chip on" @click="startMatch(toRepeat)">Повторить «не знаю» и ошибки ({{ toRepeat.length }})</button>
            <button type="button" class="chip" @click="startMatch()">Заново</button>
          </div>
        </div>
        <template v-else>
          <p class="rv-pick">Часть {{ fullIdx + 1 }} из {{ fullParts.length }}</p>
          <MatchGame :key="matchId + '-' + fullIdx" :words="fullParts[fullIdx]!" :show-reading="showReading" skippable :step-label="lastPart ? 'Показать итог' : 'Дальше →'" @next="nextPart" />
        </template>
      </template>
      <MatchGame v-else :key="matchId" :words="matchWords" :show-reading="showReading" skippable @again="startMatch()" @retry="startMatch($event)" />
    </div>
    <template v-else>
    <p class="rv-info">
      <span>В раунде: <b>{{ parts.due }}</b> пора повторить · <b>{{ parts.new }}</b> новых · <b>{{ parts.extra }}</b> на закрепление.</span>
      <span class="kbd">пробел — перевернуть · 1 — помню · 2 — не помню · 3 — трудно</span>
      <span v-if="heldKeys.length" class="rv-held">Убрано из повторения: <b>{{ heldKeys.length }}</b> <button type="button" class="rv-link" @click="releaseAll">вернуть все</button></span>
    </p>
    <div class="rv-prog" role="progressbar" :aria-valuenow="done" aria-valuemin="0" :aria-valuemax="total" aria-label="Сколько карточек уже вспомнилось">
      <i :style="{ width: (total ? (done / total) * 100 : 0) + '%' }"></i>
    </div>
    <div class="rv-stage">
      <div ref="deckEl" class="rv-deck" :class="{ end: finished }">
        <div v-if="finished" class="fc rv-end">
          <div class="rv-score">{{ firstTry }} <small>из {{ total }}</small></div>
          <p class="rv-end-t">с первого раза</p>
          <p class="rv-end-s">
            <template v-if="firstTry === total"><Icon name="sakura" /> Все карточки с первого раза!</template>
            <template v-else>Карточки с «Не помню» вернутся первыми в следующих раундах.</template>
          </p>
          <MoodAsk class="rv-mood" />
        </div>
        <template v-else-if="card">
          <!-- переворот: карточка стоит на месте и вращается вокруг вертикальной оси; ключ меняется на каждой карточке, чтобы новая появлялась лицом без вращения (иначе на миг виден ответ) -->
          <div class="rv-persp">
            <div :key="step" ref="flipEl" class="rv-flip" :class="{ flipped: open }" role="button" tabindex="0" :aria-pressed="open" aria-label="Перевернуть карточку" @click="open = !open" @keydown.enter.stop.prevent="open = !open">
              <div class="fc rv-face rv-front" :class="{ 'has-pic': pic }" :aria-hidden="open">
                <div class="rv-txt">
                  <div class="big" :class="{ long }">{{ front }}</div>
                  <div class="hint">{{ revOn ? 'вспомни слово по-корейски и нажми, чтобы перевернуть' : 'вспомни перевод и нажми, чтобы перевернуть' }}</div>
                </div>
                <img v-if="pic" class="rv-pic" :src="pic" alt="" />
              </div>
              <div class="fc rv-face rv-back" :class="{ 'has-pic': pic }" :aria-hidden="!open">
                <div class="rv-txt">
                  <div class="big" :class="{ long }">{{ card.word.k }}</div>
                  <div class="ans" :class="{ long }">
                    {{ card.word.r }}<b>{{ card.word.t }}</b><small>{{ card.word.s }}</small>
                  </div>
                </div>
                <img v-if="pic" class="rv-pic" :src="pic" alt="" />
              </div>
            </div>
          </div>
          <span class="rv-kind" :class="card.kind">{{ KIND[card.kind] }}</span>
          <div class="rv-top">
            <span ref="countEl" class="rv-count">осталось {{ left }}</span>
            <button type="button" class="rv-icon" title="Новый раунд" aria-label="Новый раунд" @click="start">⇄</button>
          </div>
          <div v-if="canMark" class="rv-bottom"><MarkStar kind="w" :id="card.word.k" /></div>
        </template>
        <div v-else class="fc rv-end"><p class="rv-end-s">В этой группе пока нет карточек.</p></div>
      </div>
    </div>
    <div class="fcb rv-act">
      <button v-if="finished || !card" type="button" @click="start">Ещё раунд →</button>
      <button v-else-if="!open" type="button" class="plain" @click="open = true">Показать ответ</button>
      <template v-else>
        <button type="button" class="rv-yes" @click="answer(true)">Помню <kbd>1</kbd></button>
        <button type="button" class="rv-no" @click="answer(false)">Не помню <kbd>2</kbd></button>
        <button type="button" class="rv-hard" title="Вспомнил(а) с трудом: повторю чуть раньше" @click="answer(true, true)">Трудно <kbd>3</kbd></button>
        <button v-if="card?.key" type="button" class="rv-know" :title="`Убрать слово из повторения на ${HOLD_DAYS} дней`" @click="know">Знаю точно</button>
      </template>
    </div>
    </template>
    </template>
    </template>
  </div>
</template>

<style>
/* ===== Повторение: Юна и стопка карточек (двигай здесь) ===== */
.review-page .rv-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0 14px; }
.review-page .rv-face.has-pic { display: grid; grid-template-columns: minmax(0, 1fr) clamp(170px, 34%, 300px); align-items: center; column-gap: 20px; }
.review-page .rv-txt { min-width: 0; }
.review-page .rv-pic { display: block; width: 100%; aspect-ratio: 1; object-fit: contain; border-radius: 18px; }
.review-page .rv-stage { position: relative; display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 0.7fr); align-items: end; gap: 0; }
.review-page .rv-deck { position: relative; z-index: 2; margin: 28px 22px 26px 0; }
/* две «карточки» под верхней: смещены вправо и вниз */
.review-page .rv-deck::before, .review-page .rv-deck::after { content: ""; position: absolute; z-index: -1; inset: 0; border-radius: 22px;
  background: rgba(255, 255, 255, .55); border: 1px solid rgba(255, 255, 255, .9); box-shadow: 0 10px 28px rgba(110, 90, 190, .12); }
.review-page .rv-deck::before { transform: translate(12px, 12px); }
.review-page .rv-deck::after { transform: translate(24px, 24px); opacity: .6; }
.review-page .rv-deck .fc { margin-top: 0; position: relative; }
/* 3D-переворот: перспектива на родителе, вращается .rv-flip, обе стороны лежат в одной ячейке сетки (высота по большей, карточка не прыгает).
   Тень остаётся у сторон (box-shadow): filter на вращаемом элементе сплющил бы 3D. */
.review-page .rv-persp { perspective: 1100px; }
.review-page .rv-flip { display: grid; transform-style: preserve-3d; transition: transform 850ms cubic-bezier(.2, .75, .25, 1); cursor: pointer; border-radius: 22px; }
.review-page .rv-flip.flipped { transform: rotateY(180deg); }
.review-page .rv-flip:focus-visible { outline: 2px solid var(--accent, #8a6cf0); outline-offset: 4px; }
.review-page .rv-face { grid-area: 1 / 1; min-width: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
.review-page .rv-back { transform: rotateY(180deg); }
@media (prefers-reduced-motion: reduce) { .review-page .rv-flip { transition: none; } }
.review-page .rv-top { position: absolute; z-index: 3; top: 18px; right: 20px; display: flex; align-items: center; gap: 8px; cursor: default; }
.review-page .rv-count { padding: 6px 14px; font-size: 13px; font-weight: 700; color: var(--muted); background: rgba(150, 130, 230, .14); border-radius: 999px; }
.review-page .rv-icon { width: 34px; height: 34px; display: grid; place-items: center; font-size: 16px; color: var(--muted);
  background: rgba(150, 130, 230, .14); border: 0; border-radius: 50%; cursor: pointer; }
.review-page .rv-icon:hover { background: rgba(150, 130, 230, .28); }
.review-page .rv-bottom { position: absolute; z-index: 3; right: 20px; bottom: 18px; }
.review-page .rv-bottom .mark-star { width: 40px; height: 40px; font-size: 18px; border-radius: 50%; border: 1px solid var(--line); background: rgba(255, 255, 255, .6); }
.review-page .rv-yuna { --w: 100%; --x: 0px; --y: 0px; width: var(--w); max-width: 600px; justify-self: end; align-self: end; height: auto;
  transform: translate(var(--x), var(--y)); pointer-events: none; user-select: none; }
/* список групп: маленькие карточки */
.review-page .rv-sum { margin-top: 14px; }
.review-page .rv-sum h3 { margin: 0 0 12px; font-size: 20px; }
.review-page .rv-sum-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
.review-page .rv-sum-box { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 14px 8px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line); }
.review-page .rv-sum-box b { font-size: 30px; }
.review-page .rv-sum-box span { font-size: 13px; color: var(--muted); }
.review-page .rv-sum-box.ok b { color: var(--ok); }
.review-page .rv-sum-box.bad b { color: var(--bad); }
.review-page .rv-sum details { margin: 8px 0; }
.review-page .rv-sum summary { cursor: pointer; font-weight: 600; }
.review-page .rv-sum ul { margin: 8px 0 0; padding-left: 20px; columns: 2; column-gap: 24px; }
.review-page .rv-sum .ko { font-family: var(--ko); font-weight: 700; }
.review-page .rv-sum-act { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
@media (max-width: 560px) { .review-page .rv-sum ul { columns: 1; } }
.review-page .rv-pick { margin: 0 0 14px; color: var(--muted); font-size: 15px; }
.review-page .rv-gsec { margin-bottom: 18px; }
.review-page .rv-gsec h3 { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font-size: 20px; font-weight: 700; color: var(--ink); }
.review-page .rv-sico { width: 26px; height: 26px; color: var(--violet, #8a6cf0); }
.review-page .rv-ggrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(176px, 1fr)); gap: 12px; }
/* карточка группы: иконка слева, знак и название справа, внизу число слов и тонкая полоса; бледная большая иконка в углу */
.review-page .rv-gcard { position: relative; display: grid; grid-template-columns: 34px minmax(0, 1fr); grid-template-rows: auto 1fr; column-gap: 10px; align-items: start; min-height: 118px; padding: 12px 14px 12px; font: inherit; text-align: left; color: var(--ink); cursor: pointer; overflow: hidden;
  background: rgba(255, 255, 255, .62); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); border: 1.5px solid rgba(255, 255, 255, .95); border-radius: 18px; box-shadow: 0 6px 18px rgba(110, 90, 190, .1);
  transition: transform .18s, box-shadow .18s, border-color .18s, background .18s; }
.review-page .rv-gcard:hover { transform: translateY(-3px); border-color: var(--violet, #8a6cf0); background: rgba(255, 255, 255, .85); box-shadow: 0 12px 26px rgba(110, 90, 190, .18); }
.review-page .rv-gcard:focus-visible { outline: none; border-color: var(--violet, #8a6cf0); box-shadow: 0 0 0 3px rgba(138, 108, 240, .25); }
.review-page .rv-gico { grid-row: 1; width: 30px; height: 30px; margin-top: 2px; color: var(--violet, #8a6cf0); }
.review-page .rv-gwm { position: absolute; right: -6px; bottom: -8px; width: 74px; height: 74px; color: var(--violet, #8a6cf0); opacity: .13; pointer-events: none; transition: opacity .18s, transform .18s; }
.review-page .rv-gcard:hover .rv-gwm { opacity: .22; transform: scale(1.06) rotate(-4deg); }
.review-page .rv-gt { grid-row: 1; display: flex; flex-direction: column; min-width: 0; }
.review-page .rv-gw { font-size: 21px; font-weight: 700; line-height: 1.15; padding-right: 62px; }
.review-page .rv-gt b { font-size: 13.5px; font-weight: 600; line-height: 1.2; }
.review-page .rv-gdue { position: absolute; right: 10px; top: 10px; padding: 1px 8px; font-size: 11px; font-weight: 700; color: var(--ink); background: rgba(255, 255, 255, .9); border: 1px solid var(--ink); border-radius: 99px; }
.review-page .rv-gfoot { grid-column: 1 / -1; grid-row: 2; align-self: end; display: flex; flex-direction: column; gap: 5px; position: relative; }
.review-page .rv-gfoot small { font-size: 12.5px; color: var(--muted); }
.review-page .rv-gbar { display: block; width: calc(100% - 8px); height: 4px; border-radius: 99px; background: rgba(32, 38, 92, .12); overflow: hidden; }
.review-page .rv-gbar u { display: block; height: 100%; width: var(--p, 0%); background: var(--ink); border-radius: 99px; text-decoration: none; }
.review-page .rv-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin: 4px 0 14px; }
.review-page .rv-bar .chip { cursor: pointer; color: var(--ink); }
.review-page .rv-bar .chip.on { color: #fff; }
.review-page .rv-gname { font-size: 15px; font-weight: 700; }
.review-page .rv-modes { display: flex; flex-wrap: wrap; gap: 8px; }
.review-page .rv-match { margin-top: 14px; }
@media (max-width: 520px) { .review-page .rv-ggrid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
/* порция: два поля с числами рядом со списком групп */
.review-page .rv-num { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--muted); }
.review-page .rv-num input { width: 74px; padding: 10px 12px; font: inherit; font-weight: 700; color: var(--ink); text-align: center;
  border: 1px solid var(--line); background: var(--surface); border-radius: 12px; }
.review-page .rv-opts { align-items: center; gap: 10px 22px; }
.review-page .rv-chk { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--muted); cursor: pointer; }
.review-page .rv-chk input { width: 16px; height: 16px; margin: 0; accent-color: var(--gold); cursor: pointer; }
.review-page .rv-num input:focus-visible { outline: 2px solid var(--accent, #8a6cf0); outline-offset: 2px; }
.review-page .rv-info { margin: 14px 0 0; font-size: 14px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: baseline; }
.review-page .rv-info b { color: var(--ink); }
.review-page .rv-info .kbd { font-size: 12px; }
.review-page .rv-link { border: 0; background: none; padding: 0; font: inherit; color: var(--accent); text-decoration: underline; cursor: pointer; }
/* полоска раунда: растёт плавно с каждой вспомненной карточкой */
.review-page .rv-prog { margin-top: 12px; height: 8px; border-radius: 999px; background: rgba(150, 130, 230, .16); overflow: hidden; }
.review-page .rv-prog i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #f29ac9, #8fb8f5); transition: width .45s cubic-bezier(.2, .75, .25, 1); }
.review-page .rv-kind { position: absolute; z-index: 3; top: 18px; left: 20px; padding: 6px 14px; font-size: 13px; font-weight: 700; border-radius: 999px;
  color: var(--muted); background: rgba(150, 130, 230, .14); }
.review-page .rv-kind.due { color: var(--bad); background: var(--bad-bg); }
.review-page .rv-kind.new { color: var(--ok); background: var(--ok-bg); }
.review-page .rv-act button { display: inline-flex; align-items: center; gap: 8px; }
.review-page .rv-act kbd { font: inherit; font-size: 12px; padding: 1px 7px; border-radius: 6px; background: rgba(255, 255, 255, .28); }
.study .review-page .rv-act button.rv-yes { background: #3fa77a; border-color: #3fa77a; }
.study .review-page .rv-act button.rv-no { background: #d1607a; border-color: #d1607a; }
.study .review-page .rv-act button.rv-hard { background: #9a6209; border-color: #9a6209; }
.study .review-page .rv-act button.rv-know { background: transparent; color: var(--ink); border-color: var(--line); }
/* место под метку «пора повторить / новое слово» над словом */
.review-page .rv-deck .rv-face { padding-top: 68px; }
/* итог раунда */
.review-page .rv-end { align-items: center; text-align: center; cursor: default; }
.review-page .rv-score { font-family: var(--serif); font-size: clamp(64px, 9vw, 104px); font-weight: 700; line-height: 1; font-variant-numeric: lining-nums; }
.review-page .rv-score small { font-size: .38em; color: var(--muted); font-weight: 600; }
.review-page .rv-end-t { margin: 8px 0 0; font-size: 18px; font-weight: 700; }
.review-page .rv-end-s { margin: 10px 0 0; font-size: 15px; color: var(--muted); }
.review-page .rv-mood { justify-content: center; margin: 16px 0 0; }
@media (prefers-reduced-motion: reduce) { .review-page .rv-prog i { transition: none; } }
/* предложения и длинные слова: мельче и с переносом, перевод тоже */
.review-page .fc .big.long { font-size: clamp(26px, 3.6vw, 44px); line-height: 1.25; overflow-wrap: anywhere; }
.review-page .fc .ans.long b { font-size: 26px; line-height: 1.25; }
@media (max-width: 900px) {
  .review-page .rv-stage { grid-template-columns: 1fr; }
  .review-page .rv-yuna { max-width: 280px; justify-self: center; }
}
</style>
