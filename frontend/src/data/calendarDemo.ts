/**
 * Демо «Календарь» (/calendar-demo): расписание суббот по книге, слова дня, записи, отметки, напоминания для Telegram.
 * Всё хранится в браузере (localStorage), на сервере ничего не пишется; в Telegram уходит только то, что нажато кнопкой.
 */
import { G, type Gram } from '@/data/korean/grammar'
import { plain } from '@/lib/grammarView'
import { seededRandom } from '@/lib/seeded'
import { STUDY } from '@/data/korean/study'
import type { Word } from '@/data/korean/words'

export const STORE_KEY = 'kd_calendar_demo_v1'
export const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
export const MIN_WORDS = 50
export const MAX_WORDS = 150
/** Сколько тем на один урок (суббота). */
export const PER_LESSON = 2

const pad = (n: number) => String(n).padStart(2, '0')
export const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y!, m! - 1, d)
}
export const addDays = (k: string, n: number) => {
  const d = parseKey(k)
  d.setDate(d.getDate() + n)
  return keyOf(d)
}
export const mondayKey = (k: string) => addDays(k, -((parseKey(k).getDay() + 6) % 7))
export const isSaturday = (k: string) => parseKey(k).getDay() === 6
export const daysBetween = (a: string, b: string) => Math.round((parseKey(b).getTime() - parseKey(a).getTime()) / 86_400_000)

/* ---------- расписание суббот ---------- */

export interface Lesson {
  /** суббота, ГГГГ-ММ-ДД */
  day: string
  /** номер урока по счёту */
  no: number
  topics: LessonTopic[]
}
export interface LessonTopic {
  id: string
  ko: string
  ru: string
  bk: string
  done: boolean
}

/** Место в книге → число для сортировки: 1A раньше 1B, дальше единица, урок, номер кружка. */
export function bkKey(bk: string): number {
  const m = bk.match(/(\d+)-(\d+)\s*([①②③④⑤⑥⑦⑧])/)
  if (!m) return 99999
  const circle = '①②③④⑤⑥⑦⑧'.indexOf(m[3]!) + 1
  return (bk.startsWith('2A') ? 20000 : bk.startsWith('1B') ? 10000 : 0) + Number(m[1]) * 100 + Number(m[2]) * 10 + circle
}

/** Все темы книги по порядку: сначала пройденные, потом остальные (каждая в порядке книги). */
export function bookTopics(cards: Gram[] = G): LessonTopic[] {
  const withBk = cards.filter(g => g.bk)
  const sorted = (list: Gram[]) => [...list].sort((a, b) => bkKey(a.bk!) - bkKey(b.bk!))
  const t = (g: Gram): LessonTopic => ({ id: g.id, ko: plain(g.ko), ru: plain(g.ru), bk: g.bk!, done: g.st === 'ok' })
  return [...sorted(withBk.filter(g => g.st === 'ok')), ...sorted(withBk.filter(g => g.st !== 'ok'))].map(t)
}

/** Суббота этой недели или ближайшая будущая. */
export const anchorSaturday = (today: string) => addDays(today, (6 - parseKey(today).getDay() + 7) % 7)

/** Расписание: по две темы каждую субботу; пройденные уходят в прошлое, остальные идут вперёд от ближайшей субботы. */
export function lessonSchedule(today: string, cards: Gram[] = G): Lesson[] {
  const topics = bookTopics(cards)
  const doneCount = topics.filter(x => x.done).length
  const pastWeeks = Math.ceil(doneCount / PER_LESSON)
  const first = addDays(anchorSaturday(today), -pastWeeks * 7)
  const out: Lesson[] = []
  for (let i = 0; i * PER_LESSON < topics.length; i++) {
    out.push({ day: addDays(first, i * 7), no: i + 1, topics: topics.slice(i * PER_LESSON, (i + 1) * PER_LESSON) })
  }
  return out
}

/* ---------- слова дня ---------- */

/** Сколько слов в наборе дня по умолчанию: от 50 до 150, зависит от даты. */
export function defaultCount(day: string): number {
  return MIN_WORDS + Math.floor(seededRandom('count:' + day)() * (MAX_WORDS - MIN_WORDS + 1))
}

/** Набор слов дня: перемешивание от зерна (дата + «соль» для кнопки «Перемешать»), одинаковый при каждом открытии. */
export function dayWords(day: string, count: number, salt = 0, pool: Word[] = STUDY): Word[] {
  const rnd = seededRandom(`words:${day}:${salt}`)
  const idx = pool.map((_, i) => i)
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[idx[i], idx[j]] = [idx[j]!, idx[i]!]
  }
  return idx.slice(0, Math.min(count, pool.length)).map(i => pool[i]!)
}

/* ---------- данные пользователя ---------- */

export interface Note {
  id: string
  day: string
  time: string
  title: string
  text: string
  tag: string
  done: boolean
}
export interface Reminder {
  id: string
  day: string
  time: string
  text: string
  sent: boolean
  sentAt?: number
}
export interface DayStat {
  total: number
  ok: number
}
export interface TaskWork {
  answer: string
  verdict: string
  checked: boolean
  /** номер набора «Перевод по грамматикам», взятого для этого дела */
  setId?: string
  /** итоги тренажёров дела: слово или предложение (корейское) → верно ли с первого раза; новый ответ перекрывает прежний */
  res?: Record<string, boolean>
}
export interface DemoState {
  v: 1
  notes: Note[]
  /** отметки дня: id из MARKS */
  marks: Record<string, string[]>
  /** самочувствие дня 1–5 */
  mood: Record<string, number>
  reminders: Reminder[]
  /** выученные слова: номер слова → true */
  known: Record<number, true>
  /** свой размер набора и «соль» перемешивания по дням */
  counts: Record<string, number>
  salts: Record<string, number>
  /** результаты тренировок по дням */
  stats: Record<string, DayStat>
  /** марафон: сделанные дела по дням (id дел из calendarMarathon) */
  marathon: Record<string, string[]>
  /** работа над заданиями марафона: мои ответы, вердикт Claude и отметка «проверено» (ключ: id дела) */
  work: Record<string, TaskWork>
  autoSend: boolean
}

export const MARKS = [
  { id: 'study', label: 'занятия', color: '#7c8cf0' },
  { id: 'hw', label: 'домашка', color: '#e58bb8' },
  { id: 'lesson', label: 'урок с Лерой', color: '#f0a35c' },
  { id: 'hard', label: 'было сложно', color: '#e5758a' },
  { id: 'key', label: 'важно', color: '#d4a72c' },
  { id: 'rest', label: 'отдых', color: '#6fc3a3' },
] as const
export const markColor = (id: string) => MARKS.find(m => m.id === id)?.color ?? '#aaa'

export const TAGS = ['урок', 'домашка', 'слова', 'грамматика', 'повторение', 'другое'] as const
export const MOODS = ['очень трудно', 'трудно', 'нормально', 'хорошо', 'отлично']

export const emptyState = (): DemoState => ({ v: 1, notes: [], marks: {}, mood: {}, reminders: [], known: {}, counts: {}, salts: {}, stats: {}, marathon: {}, work: {}, autoSend: false })

let uid = 0
export const newId = () => `${Date.now().toString(36)}${(uid++).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`

/** Проверка загруженного (из localStorage или файла): всё лишнее и кривое отбрасывается. */
export function sanitize(raw: unknown): DemoState | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<DemoState>
  if (r.v !== 1) return null
  const dayOk = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)
  const timeOk = (x: unknown): x is string => typeof x === 'string' && (x === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(x))
  const s = emptyState()
  for (const n of Array.isArray(r.notes) ? r.notes : []) {
    if (n && dayOk(n.day) && timeOk(n.time) && typeof n.title === 'string') s.notes.push({ id: String(n.id || newId()), day: n.day, time: n.time, title: n.title.slice(0, 100), text: String(n.text ?? '').slice(0, 3000), tag: String(n.tag ?? 'другое').slice(0, 30), done: !!n.done })
  }
  for (const x of Array.isArray(r.reminders) ? r.reminders : []) {
    if (x && dayOk(x.day) && timeOk(x.time) && x.time && typeof x.text === 'string') s.reminders.push({ id: String(x.id || newId()), day: x.day, time: x.time, text: x.text.slice(0, 600), sent: !!x.sent, ...(typeof x.sentAt === 'number' ? { sentAt: x.sentAt } : {}) })
  }
  for (const [d, list] of Object.entries(r.marks ?? {})) if (dayOk(d) && Array.isArray(list)) s.marks[d] = list.filter(m => MARKS.some(k => k.id === m))
  for (const [d, v] of Object.entries(r.mood ?? {})) if (dayOk(d) && typeof v === 'number' && v >= 1 && v <= 5) s.mood[d] = v
  for (const k of Object.keys(r.known ?? {})) if (Number.isInteger(Number(k))) s.known[Number(k)] = true
  for (const [d, v] of Object.entries(r.counts ?? {})) if (dayOk(d) && typeof v === 'number') s.counts[d] = Math.min(MAX_WORDS, Math.max(MIN_WORDS, Math.round(v)))
  for (const [d, v] of Object.entries(r.salts ?? {})) if (dayOk(d) && typeof v === 'number') s.salts[d] = Math.round(v)
  for (const [d, v] of Object.entries(r.stats ?? {})) if (dayOk(d) && v && typeof v.total === 'number' && typeof v.ok === 'number') s.stats[d] = { total: v.total, ok: v.ok }
  for (const [d, v] of Object.entries(r.marathon ?? {})) if (dayOk(d) && Array.isArray(v)) s.marathon[d] = v.filter((x): x is string => typeof x === 'string').slice(0, 40)
  for (const [id, w] of Object.entries(r.work ?? {})) if (/^\d{4}-\d{2}-\d{2}:[A-Za-z0-9-]+$/.test(id) && w && typeof w === 'object') s.work[id] = { answer: String(w.answer ?? '').slice(0, 4000), verdict: String(w.verdict ?? '').slice(0, 300), checked: !!w.checked, ...(typeof w.setId === 'string' ? { setId: w.setId.slice(0, 40) } : {}), ...(w.res && typeof w.res === 'object' ? { res: Object.fromEntries(Object.entries(w.res).filter(([k, v]) => typeof v === 'boolean' && k.length <= 200).slice(0, 400)) } : {}) }
  s.autoSend = !!r.autoSend
  return s
}

/* ---------- тестовые данные ---------- */

/** Заполняет календарь выдуманными данными вокруг сегодняшнего дня: прошлые занятия, будущие напоминания, слова. */
export function seedDemo(today: string): DemoState {
  const s = emptyState()
  const rnd = seededRandom('demo-seed')
  const at = (n: number) => addDays(today, n)
  /** Смещение до субботы через w недель от ближайшей (уроки стоят ровно на субботах расписания). */
  const sat = (w: number) => daysBetween(today, addDays(anchorSaturday(today), w * 7))
  const note = (n: number, time: string, tag: string, title: string, text: string, done = n < 0) => s.notes.push({ id: newId(), day: at(n), time, title, text, tag, done })

  note(sat(-3), '11:00', 'урок', 'Урок: 아요/어요', 'Лера объяснила вежливое настоящее. Спрягаем 가다, 먹다, 하다.')
  note(-18, '20:00', 'домашка', 'Домашка по 아요/어요', '18 предложений из листа. Ошибка в 마시다, исправить.')
  note(sat(-2), '11:00', 'урок', 'Урок: частицы 에 и 에서', 'Место и направление: 학교에 가요, 학교에서 공부해요.')
  note(-11, '19:30', 'слова', 'Слова про еду', 'Выписать 30 слов из темы «еда» и проговорить вслух.')
  note(-10, '', 'повторение', 'Повторить частицы', 'Разобрать карточки 은/는, 이/가, 을/를 ещё раз.')
  note(sat(-1), '11:00', 'урок', 'Урок: прошедшее время', '았어요/었어요. Сравнить с настоящим, сделать 10 пар предложений.')
  note(-4, '21:00', 'домашка', 'Перевод 12 предложений', 'Перевод по грамматикам, уровень 2.')
  note(-2, '', 'грамматика', 'Вопросы к Лере', 'Чем отличаются 못 и 안? Когда ставить 도?')
  note(sat(0), '11:00', 'урок', 'Урок с Лерой', 'Две новые темы из расписания. Взять тетрадь и ручку.', false)
  note(0, '18:30', 'слова', 'Слова дня', 'Пройти набор слов дня в тренажёре, не меньше 50.', false)
  note(1, '', 'повторение', 'Разобрать ошибки урока', 'Посмотреть «Мои ошибки» и вклеить в тетрадь.', false)
  note(3, '20:00', 'домашка', 'Домашка к субботе', 'Лист с заданиями от Леры, 18 предложений.', false)
  note(5, '10:30', 'слова', 'Диктант слов', 'Пять минут писать слова по памяти, потом сверить.', false)
  note(sat(1), '11:00', 'урок', 'Урок с Лерой', 'Следующие две темы по расписанию.', false)
  note(12, '', 'другое', 'Посмотреть влог по грамматике', 'Один влог без перевода, потом с переводом.', false)
  note(sat(2), '11:00', 'урок', 'Урок с Лерой', 'Тема урока смотри в расписании.', false)

  // отметки и самочувствие за последние 16 дней, часть дней пропущена
  for (let i = -16; i <= 0; i++) {
    const k = at(i)
    if (rnd() < 0.2 && i < 0) {
      s.marks[k] = ['rest']
      continue
    }
    const m: string[] = ['study']
    if (isSaturday(k)) m.push('lesson')
    if (rnd() < 0.4) m.push('hw')
    if (rnd() < 0.15) m.push('hard')
    if (rnd() < 0.15) m.push('key')
    s.marks[k] = m
    s.mood[k] = 2 + Math.floor(rnd() * 4)
  }
  s.marks[at(-1)] = ['study', 'hw']
  s.marks[at(-2)] = ['study']
  s.marks[at(0)] = ['study']

  // слова: на прошлые дни часть набора уже выучена, у дней есть результаты тренировок
  for (let i = -12; i <= -1; i++) {
    const k = at(i)
    if (s.marks[k]?.includes('rest')) continue
    const list = dayWords(k, defaultCount(k))
    const take = 25 + Math.floor(rnd() * 25)
    list.slice(0, take).forEach(w => (s.known[w.n] = true))
    const total = 30 + Math.floor(rnd() * 40)
    s.stats[k] = { total, ok: Math.round(total * (0.6 + rnd() * 0.35)) }
  }
  {
    const k = at(0)
    dayWords(k, defaultCount(k)).slice(0, 12).forEach(w => (s.known[w.n] = true))
    s.stats[k] = { total: 20, ok: 15 }
  }

  // напоминания для Telegram: старые уже «отправлены», будущие ждут
  const rem = (n: number, time: string, text: string, sent: boolean) => s.reminders.push({ id: newId(), day: at(n), time, text, sent, ...(sent ? { sentAt: Date.now() - 86_400_000 } : {}) })
  rem(sat(-1), '10:45', 'Через 15 минут урок с Лерой', true)
  rem(sat(-1) - 1, '20:00', 'Завтра урок. Повтори прошлую тему и подготовь вопросы.', true)
  rem(sat(0), '10:45', 'Через 15 минут урок с Лерой', sat(0) < 0 || (sat(0) === 0 && new Date().getHours() >= 11))
  rem(0, '23:30', 'Отметь день и пройди хотя бы 20 слов, чтобы не прерывать серию.', false)
  rem(1, '20:00', 'Разобрать ошибки урока в «Моих ошибках».', false)
  rem(3, '20:00', 'Домашка к субботе: лист с заданиями, 18 предложений.', false)
  rem(sat(1) - 1, '20:00', 'Завтра урок. Повтори две последние темы и слова недели.', false)
  rem(sat(1), '10:45', 'Через 15 минут урок с Лерой', false)
  return s
}

/* ---------- расчёты ---------- */

export const hasStudy = (s: DemoState, k: string) => (s.marks[k] ?? []).some(m => m === 'study' || m === 'lesson' || m === 'hw') || (s.stats[k]?.total ?? 0) > 0

/** Серия дней подряд с занятиями: сегодня, если занимались, иначе от вчера. */
export function streak(s: DemoState, today: string): number {
  let k = hasStudy(s, today) ? today : addDays(today, -1)
  let n = 0
  while (hasStudy(s, k)) {
    n++
    k = addDays(k, -1)
  }
  return n
}

/** Время напоминания в миллисекундах (местное время браузера). */
export function reminderAt(r: Pick<Reminder, 'day' | 'time'>): number {
  const [h, m] = r.time.split(':').map(Number)
  const d = parseKey(r.day)
  d.setHours(h!, m!, 0, 0)
  return d.getTime()
}

/** Текст сообщения для Telegram: напоминание с датой и подсказкой по уроку. */
export function reminderMessage(r: Pick<Reminder, 'day' | 'time' | 'text'>, lesson?: Lesson): string {
  const d = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseKey(r.day))
  const lines = [`우리말 · напоминание`, `${d}, ${r.time}`, '', r.text]
  if (lesson) lines.push('', `Темы урока: ${lesson.topics.map(t => t.ko).join(' и ')}`)
  return lines.join('\n').slice(0, 900)
}

/** Сводка дня для Telegram: записи, слова, урок. */
export function daySummary(s: DemoState, day: string, lesson: Lesson | undefined, wordCount: number): string {
  const d = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(parseKey(day))
  const notes = s.notes.filter(n => n.day === day).sort((a, b) => a.time.localeCompare(b.time))
  const lines = [`우리말 · план на день`, d, '']
  if (lesson) lines.push(`Урок ${lesson.no}: ${lesson.topics.map(t => `${t.ko} (${t.ru})`).join('; ')}`, '')
  if (notes.length) lines.push(...notes.map(n => `${n.done ? '[x]' : '[ ]'} ${n.time ? n.time + ' ' : ''}${n.title}`))
  else lines.push('Записей на этот день нет.')
  lines.push('', `Слов дня: ${wordCount}`)
  return lines.join('\n').slice(0, 900)
}
