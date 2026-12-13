<script setup lang="ts">
/**
 * Демо «Календарь» (/calendar-demo): расписание суббот (по две темы книги), записи и отметки дня, слова дня (50–150) с тренировкой,
 * напоминания и сводки для Telegram. Данные живут в браузере (localStorage), заполняются тестовыми при первом открытии.
 * Логика в composables/useCalendarDemo.ts и data/calendarDemo.ts, окно тренировки в components/calendar-demo/DayTrainer.vue.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import AuthGate from '@/components/AuthGate.vue'
import { RouterLink } from 'vue-router'
import CalendarHelp from '@/components/calendar-demo/CalendarHelp.vue'
import DayTrainer from '@/components/calendar-demo/DayTrainer.vue'
import { askConfirm } from '@/composables/useConfirm'
import { useCalendarDemo } from '@/composables/useCalendarDemo'
import { usePersisted } from '@/composables/usePersisted'
import { MARKS, MAX_WORDS, MIN_WORDS, MOODS, TAGS, WD, addDays, daysBetween, isSaturday, keyOf, markColor, mondayKey, parseKey, reminderMessage } from '@/data/calendarDemo'
import MarathonBoard from '@/components/calendar-demo/MarathonBoard.vue'
import { MARATHON_DAYS, MARATHON_END, MARATHON_START, coreDone, coreTotal } from '@/data/calendarMarathon'
import type { Word } from '@/data/korean/words'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

const progress = useProgressStore()
const toast = useToastStore()
const cal = useCalendarDemo()
const { state, today } = cal

const HELP_KEY = 'kd_calendar_help_seen'
const help = ref(false)
function closeHelp() {
  help.value = false
  try {
    localStorage.setItem(HELP_KEY, '1')
  } catch {
    /* без запоминания */
  }
}
onMounted(() => {
  cal.load()
  try {
    if (!localStorage.getItem(HELP_KEY)) help.value = true
  } catch {
    /* без запоминания */
  }
  if (!selected.value) selected.value = today.value
  if (!cursor.value) cursor.value = selected.value.slice(0, 7)
})

const isDay = (v: unknown) => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v))
const selected = usePersisted('cd_day', '', isDay)
const cursor = usePersisted('cd_month', '', v => typeof v === 'string' && (v === '' || /^\d{4}-\d{2}$/.test(v)))
const view = usePersisted<'month' | 'week' | 'agenda' | 'marathon'>('cd_view', 'month', v => v === 'month' || v === 'week' || v === 'agenda' || v === 'marathon')
const tab = usePersisted<'notes' | 'words' | 'tg' | 'marathon'>('cd_tab', 'notes', v => v === 'notes' || v === 'words' || v === 'tg' || v === 'marathon')
const tagFilter = ref('')
const query = ref('')

const fmt = (k: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('ru-RU', o).format(parseKey(k))
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const monthLabel = computed(() => (cursor.value ? cap(fmt(cursor.value + '-01', { month: 'long', year: 'numeric' })) : ''))
const dayTitle = computed(() => (selected.value ? cap(fmt(selected.value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) : ''))

/* ---------- сетка месяца и недели ---------- */
interface Cell {
  key: string
  d: number
  out: boolean
}
const monthCells = computed<Cell[]>(() => {
  if (!cursor.value) return []
  const first = cursor.value + '-01'
  const start = mondayKey(first)
  const out: Cell[] = []
  for (let i = 0; i < 42; i++) {
    const key = addDays(start, i)
    out.push({ key, d: parseKey(key).getDate(), out: key.slice(0, 7) !== cursor.value })
    if (i >= 34 && parseKey(addDays(start, i + 1)).getDay() === 1 && key.slice(0, 7) !== cursor.value) break
  }
  return out
})
const weekCells = computed(() => (selected.value ? Array.from({ length: 7 }, (_, i) => addDays(mondayKey(selected.value), i)) : []))

function shiftMonth(delta: number) {
  const [y, m] = cursor.value.split('-').map(Number)
  cursor.value = keyOf(new Date(y!, m! - 1 + delta, 1)).slice(0, 7)
}
function shiftWeek(delta: number) {
  selected.value = addDays(selected.value, delta * 7)
  cursor.value = selected.value.slice(0, 7)
}
function pick(k: string) {
  selected.value = k
  if (view.value === 'month' && k.slice(0, 7) !== cursor.value) cursor.value = k.slice(0, 7)
  closeForm()
}
/** Нажатие на день в сетке: на узком экране панель дня лежит ниже сетки, поэтому к ней прокручиваем. */
function openDay(k: string) {
  pick(k)
  if (import.meta.client && window.matchMedia('(max-width: 1050px)').matches) {
    void nextTick(() => document.querySelector('aside.day')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
}
function goToday() {
  pick(today.value)
  cursor.value = today.value.slice(0, 7)
}
const nextLesson = () => {
  const l = cal.stats.value.next
  if (l) {
    pick(l.day)
    cursor.value = l.day.slice(0, 7)
  }
}

/** Что показать в клетке дня. Считается один раз на день и пересчитывается только при изменении данных, а не при каждой отрисовке. */
function buildInfo(k: string) {
  const notes = (cal.notesByDay.value.get(k) ?? []).filter(n => !tagFilter.value || n.tag === tagFilter.value)
  const marks = state.value.marks[k] ?? []
  const words = cal.countOf(k)
  const known = cal.knownOf(k)
  return {
    lesson: cal.lessonByDay.value.get(k),
    mar: cal.marathonByDay.value.get(k)?.no,
    notes,
    marks,
    rem: (cal.remindersByDay.value.get(k) ?? []).length,
    pct: known && k <= today.value ? Math.round((known / words) * 100) : 0,
    done: notes.length > 0 && notes.every(n => n.done),
  }
}

const infoMap = computed(() => {
  const m = new Map<string, ReturnType<typeof buildInfo>>()
  for (const c of monthCells.value) m.set(c.key, buildInfo(c.key))
  for (const k of weekCells.value) m.set(k, buildInfo(k))
  return m
})
const info = (k: string) => infoMap.value.get(k) ?? buildInfo(k)

/* ---------- записи дня ---------- */
const dayNotes = computed(() => (cal.notesByDay.value.get(selected.value) ?? []).filter(n => !tagFilter.value || n.tag === tagFilter.value))
const dayLesson = computed(() => cal.lessonByDay.value.get(selected.value))
const dayMar = computed(() => cal.marathonByDay.value.get(selected.value))
/** День на доске марафона: выбранный, если он в марафоне, иначе сегодняшний или первый. */
const marDay = computed(() => dayMar.value?.day ?? (cal.marathonByDay.value.has(today.value) ? today.value : MARATHON_START))
/** Вкладка «Марафон» есть только у дней марафона: в остальных вместо неё открываются записи. */
const curTab = computed(() => (tab.value === 'marathon' && !dayMar.value ? 'notes' : tab.value))
const formOpen = ref(false)
const editingId = ref<string | null>(null)
const fTitle = ref('')
const fTime = ref('')
const fText = ref('')
const fTag = ref<string>(TAGS[0])
function closeForm() {
  formOpen.value = false
  editingId.value = null
  fTitle.value = fTime.value = fText.value = ''
  fTag.value = TAGS[0]
}
function startEdit(id: string) {
  const n = state.value.notes.find(x => x.id === id)
  if (!n) return
  formOpen.value = true
  editingId.value = id
  fTitle.value = n.title
  fTime.value = n.time
  fText.value = n.text
  fTag.value = n.tag
}
function saveNote() {
  const title = fTitle.value.trim()
  if (!title) return toast.error('Напиши название записи')
  const data = { day: selected.value, time: fTime.value, title, text: fText.value.trim(), tag: fTag.value }
  if (editingId.value) cal.updateNote(editingId.value, data)
  else cal.addNote(data)
  toast.ok(editingId.value ? 'Запись изменена' : 'Запись добавлена')
  closeForm()
}
async function dropNote(id: string) {
  if (await askConfirm({ title: 'Удалить запись?', ok: 'Удалить', danger: true })) cal.removeNote(id)
}
/** Темы урока одним нажатием становятся записью дня. */
function lessonToNote() {
  const l = dayLesson.value
  if (!l) return
  cal.addNote({ day: l.day, time: '11:00', tag: 'урок', title: `Урок ${l.no}: ${l.topics.map(t => t.ko).join(' и ')}`, text: l.topics.map(t => `${t.ko}: ${t.ru} (книга ${t.bk})`).join('\n') })
  toast.ok('Темы урока добавлены в записи')
}

/* ---------- слова дня ---------- */
const wordQuery = ref('')
const wordFilter = ref<'all' | 'new' | 'known'>('all')
const hideT = ref(false)
const trainer = ref(false)
const trainerWords = ref<Word[]>([])
function openTrainer(list: Word[]) {
  if (!list.length) return toast.info('Для этого набора нет слов')
  trainerWords.value = list
  trainer.value = true
}
const dayWordList = computed(() => (selected.value ? cal.wordsOf(selected.value) : []))
const shownWords = computed(() => {
  const q = wordQuery.value.trim().toLowerCase()
  return dayWordList.value.filter(w => {
    const k = !!state.value.known[w.n]
    if (wordFilter.value === 'new' && k) return false
    if (wordFilter.value === 'known' && !k) return false
    return !q || w.k.includes(q) || w.t.toLowerCase().includes(q) || w.r.toLowerCase().includes(q)
  })
})
const knownDay = computed(() => dayWordList.value.filter(w => state.value.known[w.n]).length)
const countModel = computed({
  get: () => cal.countOf(selected.value),
  set: v => (state.value.counts[selected.value] = v),
})
function trainDone(r: { total: number; ok: number; right: number[]; wrong: number[] }) {
  r.right.forEach(n => (state.value.known[n] = true))
  r.wrong.forEach(n => delete state.value.known[n])
  cal.addStat(selected.value, r.total, r.ok)
  toast.ok(`Тренировка сохранена: ${r.ok} из ${r.total}`)
}

/* ---------- Telegram ---------- */
const dayRem = computed(() => cal.remindersByDay.value.get(selected.value) ?? [])
const rTime = ref('20:00')
const rText = ref('')
const preview = computed(() => reminderMessage({ day: selected.value, time: rTime.value || '00:00', text: rText.value || 'Текст напоминания' }, dayLesson.value))
function addRem() {
  const text = rText.value.trim()
  if (!text) return toast.error('Напиши текст напоминания')
  if (!rTime.value) return toast.error('Выбери время')
  cal.addReminder({ day: selected.value, time: rTime.value, text })
  rText.value = ''
  toast.ok('Напоминание создано')
}
const PRESETS = [
  { t: '10:45', x: 'Через 15 минут урок с Лерой' },
  { t: '20:00', x: 'Завтра урок. Повтори прошлую тему и подготовь вопросы.' },
  { t: '19:00', x: 'Пройти слова дня в тренажёре, не меньше 50.' },
  { t: '21:30', x: 'Отметить день в календаре и сделать домашку.' },
]
function usePreset(p: { t: string; x: string }) {
  rTime.value = p.t
  rText.value = p.x
}
/** Для каждой ближайшей субботы расписания создаёт два напоминания: накануне вечером и за 15 минут до урока. */
function remindLessons() {
  let n = 0
  for (const l of cal.lessons.value.filter(x => x.day >= today.value).slice(0, 4)) {
    const eve = addDays(l.day, -1)
    const add = (day: string, time: string, text: string) => {
      if (!state.value.reminders.some(r => r.day === day && r.time === time && r.text === text)) {
        cal.addReminder({ day, time, text })
        n++
      }
    }
    add(eve, '20:00', `Завтра урок ${l.no}: ${l.topics.map(t => t.ko).join(' и ')}. Повтори прошлую тему.`)
    add(l.day, '10:45', 'Через 15 минут урок с Лерой')
  }
  toast.ok(n ? `Создано напоминаний: ${n}` : 'Все напоминания к урокам уже есть')
}

/* ---------- поиск, данные ---------- */
const found = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return []
  return state.value.notes.filter(n => n.title.toLowerCase().includes(q) || n.text.toLowerCase().includes(q) || n.tag.includes(q)).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 30)
})
function openFound(day: string) {
  query.value = ''
  tab.value = 'notes'
  pick(day)
}
const agenda = computed(() => {
  const out: { day: string; kind: 'lesson' | 'note' | 'tg' | 'mar'; time: string; title: string; sub?: string; done?: boolean }[] = []
  const from = today.value
  const to = addDays(from, 45)
  for (const l of cal.lessons.value) if (l.day >= from && l.day <= to) out.push({ day: l.day, kind: 'lesson', time: '', title: `Урок ${l.no}: ${l.topics.map(t => t.ko).join(' · ')}`, sub: l.topics.map(t => t.ru).join(' · ') })
  for (const m of cal.marathon.value) if (m.day >= from && m.day <= to) out.push({ day: m.day, kind: 'mar', time: '', title: `Марафон, день ${m.no}: ${m.words.length} слов, ${m.topics.map(t => t.ko).join(' · ')}`, sub: m.title })
  for (const n of state.value.notes) if (n.day >= from && n.day <= to && (!tagFilter.value || n.tag === tagFilter.value)) out.push({ day: n.day, kind: 'note', time: n.time, title: n.title, sub: n.tag, done: n.done })
  for (const r of state.value.reminders) if (r.day >= from && r.day <= to && !r.sent) out.push({ day: r.day, kind: 'tg', time: r.time, title: r.text })
  return out.sort((a, b) => a.day.localeCompare(b.day) || (a.time || '00').localeCompare(b.time || '00'))
})
const agendaDays = computed(() => [...new Set(agenda.value.map(a => a.day))])

function download() {
  const url = URL.createObjectURL(new Blob([cal.exportJson()], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `calendar-demo-${today.value}.json`
  a.click()
  URL.revokeObjectURL(url)
}
const fileInput = ref<HTMLInputElement>()
async function upload(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (!(await askConfirm({ title: 'Загрузить данные из файла?', text: 'Записи, отметки, результаты марафона и напоминания заменятся данными из файла.', ok: 'Загрузить', danger: true }))) return
  if (cal.importJson(await f.text())) toast.ok('Данные загружены')
  else toast.error('Файл не подошёл: нужен JSON, который выгрузил этот календарь')
}
async function reset() {
  if (await askConfirm({ title: 'Вернуть тестовые данные?', text: 'Все твои записи, отметки и напоминания в демо заменятся тестовыми.', ok: 'Вернуть', danger: true })) {
    cal.resetDemo()
    toast.ok('Тестовые данные возвращены')
  }
}
async function sendNow(id: string) {
  const r = state.value.reminders.find(x => x.id === id)
  if (r) await cal.sendReminder(r)
}
const when = (ts?: number) => (ts ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(ts) : '')
const rel = (k: string) => {
  const n = daysBetween(today.value, k)
  return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : n === -1 ? 'вчера' : n > 0 ? `через ${n} дн.` : `${-n} дн. назад`
}

/* ---------- марафон ---------- */
const marState = computed(() => {
  if (today.value < MARATHON_START) return { big: `через ${daysBetween(today.value, MARATHON_START)} дн.`, sub: `марафон стартует ${fmt(MARATHON_START, { day: 'numeric', month: 'long' })}` }
  if (today.value > MARATHON_END) return { big: 'завершён', sub: `сделано ${cal.marathonDone.value} из ${cal.marathonTotal.value} дел` }
  return { big: `день ${daysBetween(MARATHON_START, today.value) + 1} из ${MARATHON_DAYS}`, sub: `марафон: сделано ${cal.marathonDone.value} из ${cal.marathonTotal.value} дел` }
})
function openMarathon(day: string) {
  pick(day)
  view.value = 'marathon'
}
watch(selected, () => (wordQuery.value = ''))
</script>

<template>
  <AuthGate v-if="!progress.unlocked" />
  <div v-else-if="cal.ready.value" class="cd">
    <header class="top">
      <div>
        <h1>Календарь <span class="ko">우리말</span> <em>демо</em></h1>
        <p>Расписание суббот, записи и отметки, слова на каждый день, напоминания в Telegram. Данные только в этом браузере.</p>
      </div>
      <div class="tools">
        <button type="button" class="help-b" @click="help = true">Как пользоваться</button>
        <button type="button" @click="download">Выгрузить</button>
        <button type="button" @click="fileInput?.click()">Загрузить</button>
        <input ref="fileInput" type="file" accept="application/json" hidden @change="upload" />
        <button type="button" @click="reset">Тестовые данные</button>
      </div>
    </header>

    <section class="tiles">
      <div class="tile"><b>{{ cal.stats.value.streak }}</b><span>дней подряд с занятиями</span></div>
      <div class="tile"><b>{{ cal.stats.value.weekStudied }} из 7</b><span>дней с занятиями за неделю</span></div>
      <button v-if="cal.stats.value.next" class="tile click" type="button" @click="nextLesson">
        <b>{{ rel(cal.stats.value.next.day) }}</b><span>урок {{ cal.stats.value.next.no }}: {{ cal.stats.value.next.topics.map(t => t.ko).join(' · ') }}</span>
      </button>
      <div class="tile"><b>{{ cal.stats.value.knownTotal }}</b><span>слов отмечено выученными</span></div>
      <button class="tile click" type="button" @click="view = 'marathon'">
        <b>{{ marState.big }}</b><span>{{ marState.sub }}</span>
      </button>
      <div class="tile"><b>{{ cal.stats.value.notesOpen }}</b><span>дел впереди</span></div>
      <div class="tile"><b>{{ cal.stats.value.pending }}</b><span>напоминаний ждут отправки</span></div>
    </section>

    <section class="bar">
      <div class="seg">
        <button v-for="v in [['month', 'Месяц'], ['week', 'Неделя'], ['agenda', 'Список'], ['marathon', 'Марафон']] as const" :key="v[0]" type="button" :class="{ on: view === v[0] }" @click="view = v[0]">{{ v[1] }}</button>
      </div>
      <div class="nav">
        <template v-if="view === 'month'">
          <button type="button" aria-label="Месяц назад" @click="shiftMonth(-1)">‹</button>
          <b>{{ monthLabel }}</b>
          <button type="button" aria-label="Месяц вперёд" @click="shiftMonth(1)">›</button>
        </template>
        <template v-else-if="view === 'week'">
          <button type="button" aria-label="Неделя назад" @click="shiftWeek(-1)">‹</button>
          <b>{{ weekCells.length ? `${fmt(weekCells[0]!, { day: 'numeric', month: 'short' })} – ${fmt(weekCells[6]!, { day: 'numeric', month: 'short' })}` : '' }}</b>
          <button type="button" aria-label="Неделя вперёд" @click="shiftWeek(1)">›</button>
        </template>
        <b v-else-if="view === 'agenda'">Ближайшие 45 дней</b>
        <b v-else>30 дек. – 9 янв.</b>
        <button type="button" class="tdy" @click="goToday">Сегодня</button>
      </div>
      <div class="filters">
        <select v-model="tagFilter" aria-label="Фильтр по метке">
          <option value="">все метки</option>
          <option v-for="t in TAGS" :key="t" :value="t">{{ t }}</option>
        </select>
        <input v-model="query" type="search" placeholder="Поиск по записям" />
      </div>
    </section>

    <section v-if="query.trim()" class="found">
      <b>Найдено: {{ found.length }}</b>
      <button v-for="n in found" :key="n.id" type="button" @click="openFound(n.day)">
        <i>{{ fmt(n.day, { day: 'numeric', month: 'short' }) }}</i> {{ n.title }} <small>{{ n.tag }}</small>
      </button>
    </section>

    <div class="grid" :class="{ solo: view === 'marathon' }">
      <main class="main">
        <div v-if="view === 'month'" class="month">
          <div class="wd"><span v-for="(w, i) in WD" :key="w" :class="{ sat: i === 5 }">{{ w }}</span></div>
          <div class="cells">
            <button
              v-for="c in monthCells"
              :key="c.key"
              type="button"
              class="cell"
              :class="{ out: c.out, today: c.key === today, sel: c.key === selected, les: isSaturday(c.key) && info(c.key).lesson }"
              @click="openDay(c.key)"
            >
              <span class="num">{{ c.d }}</span>
              <span v-if="info(c.key).mar" class="mar-b">марафон · день {{ info(c.key).mar }}</span>
              <span v-if="info(c.key).lesson" class="les-t">
                <span v-for="t in info(c.key).lesson!.topics" :key="t.id" :class="{ ok: t.done }">{{ t.ko }}</span>
              </span>
              <span class="dots">
                <i v-for="m in info(c.key).marks.slice(0, 4)" :key="m" :style="{ background: markColor(m) }" />
              </span>
              <span class="meta">
                <b v-if="info(c.key).notes.length" :class="{ done: info(c.key).done }">{{ info(c.key).notes.length }} зап.</b>
                <b v-if="info(c.key).rem" class="tg">TG {{ info(c.key).rem }}</b>
              </span>
              <span v-if="info(c.key).pct" class="pct"><i :style="{ width: info(c.key).pct + '%' }" /></span>
            </button>
          </div>
        </div>

        <div v-else-if="view === 'week'" class="week">
          <button v-for="k in weekCells" :key="k" type="button" class="wcol" :class="{ today: k === today, sel: k === selected }" @click="openDay(k)">
            <b>{{ WD[(parseKey(k).getDay() + 6) % 7] }} <span>{{ parseKey(k).getDate() }}</span></b>
            <span v-if="info(k).mar" class="chip mar">Марафон · день {{ info(k).mar }}</span>
            <span v-if="info(k).lesson" class="chip les">Урок {{ info(k).lesson!.no }}: {{ info(k).lesson!.topics.map(t => t.ko).join(' · ') }}</span>
            <span v-for="n in info(k).notes" :key="n.id" class="chip" :class="{ done: n.done }">{{ n.time }} {{ n.title }}</span>
            <span v-for="r in cal.remindersByDay.value.get(k) ?? []" :key="r.id" class="chip tg" :class="{ sent: r.sent }">TG {{ r.time }}</span>
            <span class="wmeta">слов: {{ cal.knownOf(k) }}/{{ cal.countOf(k) }}</span>
          </button>
        </div>

        <MarathonBoard v-else-if="view === 'marathon'" :cal="cal" :day="marDay" :today="today" @pick="pick" />

        <div v-else class="agenda">
          <template v-for="d in agendaDays" :key="d">
            <h3 :class="{ sel: d === selected }" role="button" tabindex="0" @click="pick(d)" @keydown.enter="pick(d)">{{ cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })) }} <small>{{ rel(d) }}</small></h3>
            <button v-for="(a, i) in agenda.filter(x => x.day === d)" :key="d + i" type="button" class="ag" :class="[a.kind, { done: a.done }]" @click="pick(d)">
              <span class="t">{{ a.time || (a.kind === 'lesson' ? 'урок' : a.kind === 'mar' ? 'марафон' : '') }}</span>
              <b>{{ a.title }}</b>
              <small v-if="a.sub">{{ a.sub }}</small>
              <em v-if="a.kind === 'tg'">Telegram</em>
            </button>
          </template>
          <p v-if="!agenda.length" class="empty">В ближайшие 45 дней ничего нет.</p>
        </div>

        <div v-if="view !== 'marathon'" class="legend">
          <span v-for="m in MARKS" :key="m.id"><i :style="{ background: m.color }" />{{ m.label }}</span>
          <span><i class="lg-les" />тема пройдена</span>
          <span><i class="lg-tg" />напоминание в Telegram</span>
        </div>
      </main>

      <aside v-if="view !== 'marathon'" class="day">
        <div class="day-h">
          <h2>{{ dayTitle }}</h2>
          <small>{{ rel(selected) }}</small>
        </div>
        <div v-if="dayLesson" class="lesson">
          <b>Урок {{ dayLesson.no }}</b>
          <div v-for="t in dayLesson.topics" :key="t.id" class="topic" :class="{ ok: t.done }">
            <span class="k">{{ t.ko }}</span>
            <span>{{ t.ru }}</span>
            <small>{{ t.bk }}{{ t.done ? ' · пройдено' : '' }}</small>
          </div>
          <button type="button" class="mini" @click="lessonToNote">Добавить темы в записи</button>
        </div>

        <div class="marks">
          <button v-for="m in MARKS" :key="m.id" type="button" :aria-pressed="(state.marks[selected] ?? []).includes(m.id)" :class="{ on: (state.marks[selected] ?? []).includes(m.id) }" :style="{ '--c': m.color }" @click="cal.toggleMark(selected, m.id)">{{ m.label }}</button>
        </div>
        <div class="mood">
          <span>Как прошёл день:</span>
          <button v-for="n in 5" :key="n" type="button" :aria-label="`Оценка дня ${n}: ${MOODS[n - 1]}`" :aria-pressed="(state.mood[selected] ?? 0) >= n" :class="{ on: (state.mood[selected] ?? 0) >= n }" :title="MOODS[n - 1]" @click="cal.setMood(selected, n)">✳︎</button>
          <small>{{ MOODS[(state.mood[selected] ?? 0) - 1] ?? 'не отмечено' }}</small>
        </div>

        <div class="tabs" :class="{ four: dayMar }">
          <button v-if="dayMar" type="button" :class="{ on: curTab === 'marathon' }" @click="tab = 'marathon'">Марафон <b>{{ coreDone(state.marathon, dayMar) }}/{{ coreTotal(dayMar) }}</b></button>
          <button type="button" :class="{ on: curTab === 'notes' }" @click="tab = 'notes'">Записи <b>{{ dayNotes.length }}</b></button>
          <button type="button" :class="{ on: curTab === 'words' }" @click="tab = 'words'">Слова <b>{{ knownDay }}/{{ dayWordList.length }}</b></button>
          <button type="button" :class="{ on: curTab === 'tg' }" @click="tab = 'tg'">Telegram <b>{{ dayRem.length }}</b></button>
        </div>

        <!-- марафон -->
        <div v-if="curTab === 'marathon' && dayMar" class="pane">
          <div class="mday">
            <b>День {{ dayMar.no }} из {{ MARATHON_DAYS }} · {{ dayMar.title }}</b>
            <p>{{ dayMar.goal }}. Минимум дня: {{ coreDone(state.marathon, dayMar) }} из {{ coreTotal(dayMar) }} дел.</p>
            <div class="wprog"><i :style="{ width: (coreTotal(dayMar) ? (coreDone(state.marathon, dayMar) / coreTotal(dayMar)) * 100 : 0) + '%' }" /></div>
          </div>
          <button type="button" class="go" @click="openMarathon(dayMar.day)">Открыть день на странице марафона</button>
        </div>

        <!-- записи -->
        <div v-else-if="curTab === 'notes'" class="pane">
          <ul class="notes">
            <li v-for="n in dayNotes" :key="n.id" :class="{ done: n.done }">
              <label class="chk"><input type="checkbox" :checked="n.done" :aria-label="`Сделано: ${n.title}`" @change="cal.updateNote(n.id, { done: !n.done })" /></label>
              <div class="nb">
                <b>{{ n.time }} {{ n.title }}</b>
                <p v-if="n.text">{{ n.text }}</p>
                <small>{{ n.tag }}</small>
              </div>
              <div class="na">
                <button type="button" @click="startEdit(n.id)">Изменить</button>
                <button type="button" @click="dropNote(n.id)">Удалить</button>
              </div>
            </li>
          </ul>
          <p v-if="!dayNotes.length && !formOpen" class="empty">На этот день записей нет.</p>
          <form v-if="formOpen" class="form" @submit.prevent="saveNote">
            <input v-model="fTitle" maxlength="100" placeholder="Название" />
            <div class="two"><input v-model="fTime" type="time" aria-label="Время" /><select v-model="fTag" aria-label="Метка"><option v-for="t in TAGS" :key="t">{{ t }}</option></select></div>
            <textarea v-model="fText" rows="3" maxlength="3000" placeholder="Заметка" />
            <div class="two"><button class="go" type="submit">{{ editingId ? 'Сохранить' : 'Добавить' }}</button><button type="button" @click="closeForm">Отмена</button></div>
          </form>
          <button v-else type="button" class="go" @click="formOpen = true">Новая запись</button>
        </div>

        <!-- слова -->
        <div v-else-if="curTab === 'words'" class="pane">
          <div class="wprog"><i :style="{ width: (dayWordList.length ? (knownDay / dayWordList.length) * 100 : 0) + '%' }" /></div>
          <div v-if="!dayMar" class="wtop">
            <label>Слов в наборе: <b>{{ countModel }}</b><input v-model.number="countModel" type="range" :min="MIN_WORDS" :max="MAX_WORDS" /></label>
            <button type="button" class="mini" @click="cal.reshuffle(selected)">Перемешать</button>
          </div>
          <p v-else class="hint">Набор марафона: {{ dayWordList.length }} слов, слова №{{ dayMar.range[0] }}–{{ dayMar.range[1] }} по порядку курса. Число и состав в марафоне не меняются.</p>
          <button type="button" class="go" @click="openTrainer(dayWordList)">Тренировать набор</button>
          <div class="wfil">
            <input v-model="wordQuery" type="search" placeholder="Найти слово" />
            <select v-model="wordFilter"><option value="all">все</option><option value="new">не выучены</option><option value="known">выучены</option></select>
            <label class="inl"><input v-model="hideT" type="checkbox" /> скрыть перевод</label>
          </div>
          <ul class="words">
            <li v-for="w in shownWords" :key="w.n" :class="{ known: state.known[w.n] }" role="button" tabindex="0" :aria-pressed="!!state.known[w.n]" @click="cal.toggleKnown(w.n)" @keydown.enter.prevent="cal.toggleKnown(w.n)" @keydown.space.prevent="cal.toggleKnown(w.n)">
              <span class="wk">{{ w.k }}</span>
              <span class="wr">{{ w.r }}</span>
              <span class="wt" :class="{ hid: hideT }">{{ w.t }}</span>
            </li>
          </ul>
          <p v-if="!shownWords.length" class="empty">Ничего не найдено.</p>
          <p class="hint">Нажми на слово, чтобы отметить выученным. Тренировка записывает результат в день.</p>
          <p v-if="state.stats[selected]" class="hint">Тренировки дня: {{ state.stats[selected]!.ok }} из {{ state.stats[selected]!.total }} верно</p>
        </div>

        <!-- Telegram -->
        <div v-else class="pane">
          <label class="auto"><input v-model="state.autoSend" type="checkbox" /> отправлять созревшие напоминания, пока эта страница открыта</label>
          <ul class="rems">
            <li v-for="r in dayRem" :key="r.id" :class="{ sent: r.sent }">
              <b>{{ r.time }}</b>
              <span>{{ r.text }}</span>
              <em>{{ r.sent ? `отправлено ${when(r.sentAt)}` : 'ждёт' }}</em>
              <div class="na">
                <button type="button" :disabled="cal.sending.value" @click="sendNow(r.id)">{{ r.sent ? 'Отправить ещё раз' : 'Отправить сейчас' }}</button>
                <button type="button" @click="cal.removeReminder(r.id)">Удалить</button>
              </div>
            </li>
          </ul>
          <p v-if="!dayRem.length" class="empty">Напоминаний на этот день нет.</p>
          <form class="form" @submit.prevent="addRem">
            <div class="presets"><button v-for="p in PRESETS" :key="p.x" type="button" @click="usePreset(p)">{{ p.t }} · {{ p.x.slice(0, 26) }}</button></div>
            <div class="two"><input v-model="rTime" type="time" aria-label="Время" /><button class="go" type="submit">Создать напоминание</button></div>
            <textarea v-model="rText" rows="2" maxlength="600" placeholder="Текст напоминания" />
          </form>
          <div class="bubble"><small>Так выглядит сообщение</small><pre>{{ preview }}</pre></div>
          <div class="two">
            <button type="button" :disabled="cal.sending.value" @click="cal.sendSummary(selected)">План дня в Telegram</button>
            <button type="button" @click="remindLessons">Напомнить об уроках</button>
          </div>
          <p class="hint">Напоминания и «Отправить сейчас» идут в тему «Напоминания» группы. Сами по времени они уходят только при включённой отправке выше и открытой странице.</p>
        </div>
      </aside>
    </div>

    <DayTrainer v-if="trainer" :words="trainerWords" :known="state.known" :day="selected" @close="trainer = false" @done="trainDone" />
    <CalendarHelp v-if="help" @close="closeHelp" @marathon="(view = 'marathon'), closeHelp()" />
  </div>
</template>

<style scoped>
.cd { --ink: #2f2c52; --muted: #6f6a9c; --line: #e8e4f7; --acc: #8f7cf0; --pink: #d64da9; min-height: 100dvh; padding: 22px clamp(12px, 3vw, 36px) 60px; color: var(--ink); background: linear-gradient(160deg, #fbeaf5 0%, #f1effc 45%, #e6f1fc 100%); font-family: Archivo, 'Noto Sans KR', sans-serif; font-weight: 600; }
.cd button, .cd select, .cd input, .cd textarea { font: inherit; color: inherit; }
.top { display: flex; flex-wrap: wrap; gap: 14px; justify-content: space-between; align-items: end; max-width: 1400px; margin: 0 auto 16px; }
h1 { margin: 0; font-size: 30px; font-weight: 700; }
h1 .ko { font-family: 'Noto Sans KR', sans-serif; color: var(--pink); }
h1 em { margin-left: 8px; padding: 2px 10px; font-size: 13px; font-style: normal; color: #fff; background: var(--acc); border-radius: 99px; vertical-align: middle; }
.top p { margin: 4px 0 0; color: var(--muted); font-size: 14px; max-width: 640px; }
.tools { display: flex; gap: 8px; flex-wrap: wrap; }
.tools button, .tools .btn, .mini, .na button, .two button:not(.go), .presets button { padding: 8px 14px; border: 1px solid var(--line); border-radius: 12px; background: #fff; font-size: 13px; cursor: pointer; }
.tools button:hover, .tools .btn:hover, .mini:hover, .na button:hover { border-color: var(--acc); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; max-width: 1400px; margin: 0 auto 14px; }
.tile { display: grid; gap: 2px; align-content: start; padding: 12px 14px; text-align: left; background: rgba(255, 255, 255, .8); border: 1px solid #fff; border-radius: 16px; box-shadow: 0 6px 20px rgba(120, 100, 200, .08); }
.tile b { font-size: 22px; font-weight: 700; }
.tile span { color: var(--muted); font-size: 12.5px; line-height: 1.35; }
.tile.click { cursor: pointer; border-color: var(--pink); }
.bar { display: flex; flex-wrap: wrap; gap: 10px 18px; align-items: center; max-width: 1400px; margin: 0 auto 12px; }
.seg { display: flex; max-width: 100%; padding: 3px; background: rgba(255, 255, 255, .8); border-radius: 14px; }
.seg button { padding: 7px 16px; border: 0; border-radius: 11px; background: transparent; cursor: pointer; }
.seg button.on { color: #fff; background: linear-gradient(135deg, var(--acc), var(--pink)); }
.nav { display: flex; align-items: center; gap: 10px; }
.nav b { min-width: 150px; text-align: center; font-size: 17px; }
.nav button { width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 99px; background: #fff; font-size: 20px; line-height: 1; cursor: pointer; }
.nav .tdy { width: auto; padding: 0 14px; font-size: 13px; }
.filters { display: flex; gap: 8px; margin-left: auto; }
.filters select, .filters input, .wfil input, .wfil select, .form input, .form select, .form textarea { padding: 8px 12px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
.found { display: grid; gap: 4px; max-width: 1400px; margin: 0 auto 12px; padding: 12px 14px; background: #fff; border-radius: 16px; }
.found button { padding: 6px 8px; border: 0; border-radius: 10px; background: transparent; text-align: left; cursor: pointer; }
.found button:hover { background: #f4f1fc; }
.found i { color: var(--pink); font-style: normal; }
.found small { color: var(--muted); }
.grid.solo { grid-template-columns: minmax(0, 1fr); }
.grid { display: grid; grid-template-columns: minmax(0, 1fr) 420px; gap: 16px; align-items: start; max-width: 1400px; margin: 0 auto; }
.main, .day { background: rgba(255, 255, 255, .85); border: 1px solid #fff; border-radius: 22px; box-shadow: 0 10px 30px rgba(120, 100, 200, .1); }
.main { padding: 14px; }
.day { position: sticky; top: 12px; max-height: calc(100dvh - 24px); overflow: auto; padding: 16px; display: grid; gap: 12px; }
.wd { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-bottom: 6px; text-align: center; color: var(--muted); font-size: 12px; }
.wd .sat { color: var(--pink); }
.cells { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; }
.cell { position: relative; display: grid; align-content: start; gap: 3px; min-height: 96px; padding: 7px; text-align: left; border: 1.5px solid var(--line); border-radius: 14px; background: #fff; cursor: pointer; transition: transform .12s, border-color .12s; overflow: hidden; }
.cell:hover { transform: translateY(-2px); border-color: var(--acc); }
.cell.out { opacity: .45; }
.cell.les { background: #fff6fb; border-color: #f3c9e2; }
.cell.today .num { color: #fff; background: var(--pink); }
.cell.sel { border-color: var(--acc); box-shadow: 0 0 0 3px rgba(143, 124, 240, .25); }
.num { display: inline-grid; place-items: center; min-width: 24px; height: 24px; padding: 0 5px; font-size: 13px; border-radius: 99px; width: fit-content; }
.les-t { display: grid; gap: 1px; font-family: 'Noto Sans KR', sans-serif; font-size: 11px; line-height: 1.25; color: #b0368c; }
.les-t span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.les-t span.ok { color: #3d8b5f; text-decoration: line-through; text-decoration-thickness: 1px; }
.dots { display: flex; gap: 3px; min-height: 7px; }
.dots i { width: 7px; height: 7px; border-radius: 99px; }
.meta { display: flex; flex-wrap: wrap; gap: 3px; }
.meta b { padding: 1px 6px; font-size: 10.5px; font-weight: 600; background: #eeeaf9; border-radius: 99px; }
.meta .done { color: #fff; background: #3d8b5f; }
.meta .tg { color: #1d6aa5; background: #dff0fc; }
.pct { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: #f1effa; }
.pct i { display: block; height: 100%; background: linear-gradient(90deg, var(--acc), var(--pink)); }
.week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.wcol { display: grid; align-content: start; gap: 5px; min-height: 260px; padding: 10px; text-align: left; border: 1.5px solid var(--line); border-radius: 16px; background: #fff; cursor: pointer; }
.wcol.sel { border-color: var(--acc); }
.wcol.today b span { color: #fff; background: var(--pink); }
.wcol b span { padding: 1px 7px; border-radius: 99px; }
.chip { padding: 5px 8px; font-size: 12px; line-height: 1.3; background: #f1effa; border-radius: 9px; }
.chip.les { background: #fde6f3; color: #b0368c; font-family: 'Noto Sans KR', sans-serif; }
.chip.done { text-decoration: line-through; opacity: .6; }
.chip.tg { background: #dff0fc; color: #1d6aa5; }
.chip.sent { opacity: .5; }
.wmeta { margin-top: auto; color: var(--muted); font-size: 11.5px; }
.agenda h3 { display: flex; gap: 8px; align-items: baseline; margin: 16px 0 6px; font-size: 15px; cursor: pointer; }
.agenda h3.sel { color: var(--pink); }
.agenda h3 small { color: var(--muted); font-weight: 600; }
.ag { display: grid; grid-template-columns: 56px 1fr auto; gap: 2px 10px; align-items: baseline; width: 100%; margin-bottom: 4px; padding: 9px 12px; text-align: left; border: 1px solid var(--line); border-radius: 12px; background: #fff; cursor: pointer; }
.ag .t { color: var(--muted); font-size: 12px; }
.ag small { grid-column: 2; color: var(--muted); }
.ag em { font-style: normal; font-size: 11px; color: #1d6aa5; }
.ag.lesson { background: #fff6fb; border-color: #f3c9e2; }
.ag.lesson b { font-family: 'Noto Sans KR', sans-serif; color: #b0368c; }
.ag.done b { text-decoration: line-through; opacity: .55; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 16px; margin-top: 14px; color: var(--muted); font-size: 12px; }
.legend span { display: flex; align-items: center; gap: 6px; }
.legend i { width: 9px; height: 9px; border-radius: 99px; }
.lg-les { background: #fde6f3; border: 1px solid #f3c9e2; }
.lg-tg { background: #dff0fc; border: 1px solid #b6d9f2; }
.day-h h2 { margin: 0; font-size: 19px; }
.day-h small { color: var(--muted); }
.lesson { display: grid; gap: 6px; padding: 12px; background: #fff6fb; border: 1px solid #f3c9e2; border-radius: 16px; }
.topic { display: grid; grid-template-columns: auto 1fr; gap: 0 10px; align-items: baseline; }
.topic .k { font-family: 'Noto Sans KR', sans-serif; font-size: 17px; color: #b0368c; }
.topic small { grid-column: 1 / -1; color: var(--muted); }
.topic.ok .k { color: #3d8b5f; }
.marks { display: flex; flex-wrap: wrap; gap: 6px; }
.marks button { padding: 5px 11px; font-size: 12.5px; border: 1.5px solid var(--c); border-radius: 99px; background: #fff; cursor: pointer; }
.marks button.on { color: #fff; background: var(--c); }
.mood { display: flex; align-items: center; gap: 4px; font-size: 13px; }
.mood span { margin-right: 4px; color: var(--muted); }
.mood button { border: 0; background: transparent; color: #d9d4ee; font-size: 22px; cursor: pointer; padding: 0 1px; }
.mood button.on { color: #f0a35c; }
.mood small { margin-left: 6px; color: var(--muted); }
.tabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 3px; background: #f1effa; border-radius: 14px; }
.tabs button { padding: 8px 4px; border: 0; border-radius: 11px; background: transparent; cursor: pointer; font-size: 13.5px; }
.tabs button.on { background: #fff; box-shadow: 0 2px 8px rgba(120, 100, 200, .15); }
.tabs b { margin-left: 4px; color: var(--pink); font-size: 12px; }
.pane { display: grid; gap: 10px; }
.empty, .hint { margin: 0; color: var(--muted); font-size: 13px; line-height: 1.45; }
.notes, .rems, .words { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.notes li { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 14px; background: #fff; }
.notes li.done .nb b { text-decoration: line-through; opacity: .55; }
.nb p { margin: 3px 0; font-size: 13.5px; font-weight: 500; line-height: 1.45; white-space: pre-line; }
.nb small { color: var(--muted); }
.na { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
.na button { padding: 4px 10px; font-size: 12px; }
.na button:disabled { opacity: .5; }
.chk input { width: 18px; height: 18px; accent-color: var(--pink); }
.form { display: grid; gap: 8px; }
.form textarea { resize: vertical; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.go { padding: 11px 16px; border: 0; border-radius: 13px; color: #fff; background: linear-gradient(135deg, var(--acc), var(--pink)); font-weight: 700; cursor: pointer; }
.go:disabled { opacity: .5; }
.wprog { height: 7px; background: #eeeaf9; border-radius: 99px; overflow: hidden; }
.wprog i { display: block; height: 100%; background: linear-gradient(90deg, var(--acc), var(--pink)); transition: width .25s; }
.wtop { display: flex; align-items: end; gap: 10px; font-size: 13px; }
.wtop label { display: grid; gap: 4px; flex: 1; }
.wfil { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.wfil input { flex: 1; min-width: 110px; }
.inl { display: flex; align-items: center; gap: 4px; font-size: 12.5px; }
.words { max-height: 360px; overflow: auto; gap: 4px; }
.words li { display: grid; grid-template-columns: 90px 1fr; gap: 0 8px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 11px; background: #fff; cursor: pointer; }
.words li.known { background: #eaf7f0; border-color: #bfe3d0; }
.wk { font-family: 'Noto Sans KR', sans-serif; font-size: 16px; font-weight: 700; }
.wr { color: var(--muted); font-size: 12px; align-self: center; }
.wt { grid-column: 1 / -1; font-size: 13.5px; font-weight: 500; }
.wt.hid { filter: blur(6px); }
.words li:hover .wt.hid { filter: none; }
.auto { display: flex; gap: 8px; align-items: start; font-size: 13px; line-height: 1.4; }
.rems li { display: grid; grid-template-columns: auto 1fr; gap: 3px 10px; padding: 10px 12px; border: 1px solid #b6d9f2; border-radius: 14px; background: #f1f8fe; }
.rems li.sent { background: #fff; border-color: var(--line); }
.rems em { grid-column: 2; font-style: normal; color: var(--muted); font-size: 12px; }
.presets { display: grid; gap: 5px; }
.presets button { text-align: left; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.bubble { padding: 12px 14px; background: #e3f2fd; border-radius: 16px 16px 16px 4px; }
.bubble small { color: var(--muted); }
.bubble pre { margin: 4px 0 0; white-space: pre-wrap; font: 500 13.5px/1.5 'Noto Sans KR', Archivo, sans-serif; }
.tabs.four { grid-template-columns: repeat(2, 1fr); }
.help-b { color: #fff; background: linear-gradient(135deg, var(--acc), var(--pink)) !important; border-color: transparent !important; }
.mar-b { padding: 1px 6px; font-size: 10px; color: #fff; background: linear-gradient(135deg, var(--acc), var(--pink)); border-radius: 99px; width: fit-content; }
.chip.mar { color: #fff; background: linear-gradient(135deg, var(--acc), var(--pink)); }
.ag.mar { background: #f6f2ff; border-color: #d9d0f7; }
.mday p { margin: 4px 0 8px; color: var(--muted); font-size: 13px; font-weight: 500; line-height: 1.45; }
.btns { display: flex; flex-wrap: wrap; gap: 6px; }
.btns .go { padding: 8px 14px; font-size: 13px; }
.pane > button:not(.go) { padding: 9px 14px; border: 1px solid var(--line); border-radius: 12px; background: #fff; cursor: pointer; }
.pane > button:disabled, .two button:disabled { opacity: .5; cursor: default; }
@media (max-width: 1050px) {
  .grid { grid-template-columns: 1fr; }
  .day { position: static; max-height: none; }
  .week { grid-template-columns: 1fr; }
  .wcol { min-height: 0; }
  .filters { margin-left: 0; width: 100%; }
}
@media (max-width: 560px) {
  .top { padding-right: 96px; }
  .seg { max-width: calc(100% - 12px); }
  .seg button { padding: 7px 9px; font-size: 13px; }
  .cell { min-height: 70px; padding: 4px; }
  .les-t, .meta b:not(.tg) { font-size: 9.5px; }
  h1 { font-size: 24px; }
}
</style>
