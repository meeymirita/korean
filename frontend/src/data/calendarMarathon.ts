/**
 * Праздничный марафон в демо-календаре (/calendar-demo): все слова платформы (`STUDY`) и вся пройденная грамматика («Мои карточки»)
 * поровну на 11 дней с 30 декабря 2026 по 9 января 2027.
 *
 * Как устроен день (по исследованиям вспоминания и интервальных повторов, источники на странице марафона):
 * - слова идут тремя блоками по ~33: просмотр с примерами, сразу вспоминание по памяти (карточки «Повторения»);
 * - вчерашние слова возвращаются утром, слова трёхдневной и недельной давности вечером (шаги платформы 1-3-7 дней);
 * - грамматика двумя заходами, между ними слова (чередование);
 * - предложения с этими же словами: перевод на корейский, набор «Перевод по грамматикам» для проверки у Claude;
 * - вывод наружу: переводы грамматики и контрольные проверяет Claude; чтение и диалоги идут в тренажёрах платформы с выбором ответа; слова по буквам не пишутся.
 * Дела делятся на «минимум» (`core`) и «по силам». 31 декабря и 1 января легче: праздник не отменяется.
 */
import { G, tabOf, type Block } from '@/data/korean/grammar'
import { plain } from '@/lib/grammarView'
import { seededRandom } from '@/lib/seeded'
import { STUDY, STUDY_TRANSLATIONS } from '@/data/korean/study'
import type { Word } from '@/data/korean/words'
import { addDays, bkKey, daysBetween } from '@/data/calendarDemo'

export const MARATHON_START = '2026-12-30'
export const MARATHON_END = '2027-01-09'
export const MARATHON_DAYS = daysBetween(MARATHON_START, MARATHON_END) + 1

export type TaskKind = 'review' | 'words' | 'grammar' | 'practice' | 'write' | 'rest' | 'exam'
/** Какие слова брать в карточки, пару и ввод: блок дня, весь день, вчера, 3 и 7 дней назад, слабые слова. */
export type SetId = 'A' | 'B' | 'C' | 'day' | 'yesterday' | 'd3' | 'd7' | 'weak'
export type Tool =
  | { t: 'cards'; set: SetId; label: string; rev?: boolean }
  | { t: 'match'; set: SetId; label: string }
  | { t: 'type'; set: SetId; dir: 'ko-ru' | 'ru-ko'; label: string }
  | { t: 'sentences'; mode: 'build' | 'type'; label: string }
  | { t: 'tset'; label: string }
  | { t: 'link'; href: string; label: string }
/** Что показать прямо в деле: слова блока, темы грамматики, предложения. */
export type Show = { t: 'batch'; i: 0 | 1 | 2 } | { t: 'topics'; from: number; to: number } | { t: 'sentences'; n: number }

/**
 * Задание на проверку в десктопном Claude. `answers`: пункты условия, ответы пишут на странице и копируют вместе с условием;
 * `chat`: условия нет, текст просто копируют в Claude, дальше разговор идёт там. `key` видит только Claude (в скопированном тексте).
 */
export interface Assignment {
  mode: 'answers' | 'chat'
  ask: string
  items: string[]
  key?: string[]
}
export interface MarathonTask {
  id: string
  /** ЧЧ:ММ */
  time: string
  min: number
  kind: TaskKind
  /** входит в «минимум дня»; остальное «по силам» */
  core: boolean
  title: string
  text: string
  show?: Show
  tools?: Tool[]
  assign?: Assignment
}
export interface MarathonTopic {
  id: string
  ko: string
  ru: string
  bk: string
}
export interface DaySentence {
  ko: string
  ru: string
}
export interface MarathonDay {
  day: string
  no: number
  type: 'normal' | 'check' | 'light' | 'final'
  title: string
  goal: string
  words: Word[]
  /** слова дня тремя блоками */
  batches: Word[][]
  range: [number, number]
  topics: MarathonTopic[]
  sentences: DaySentence[]
  tasks: MarathonTask[]
  /** минут учёбы: все дела и только «минимум» */
  minutes: number
  coreMinutes: number
}

const pad = (n: number) => String(n).padStart(2, '0')
const hm = (mins: number) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`
const shortT = (w: Word) => w.t.split(/[;,]/)[0]!.trim()

/**
 * Пройденные темы ровно из вкладки «1A + Мои карточки» страницы грамматики (решение владельца): пройденные карточки без книг 1B и 2A
 * (`bk` с «1B » и «2A » живут в своих вкладках) плюс пройденные карточки части 1 без урочных двойников `past` и `past_i`. По порядку книги.
 */
export function passedTopics(): MarathonTopic[] {
  const twin = new Set(['past', 'past_i'])
  const other = (g: { bk?: string }) => !!g.bk && (g.bk.startsWith('1B ') || g.bk.startsWith('2A '))
  return G.filter(g => g.st === 'ok' && !other(g) && (tabOf(g) === 0 || (tabOf(g) === 1 && !twin.has(g.id))))
    .map((g, i) => ({ g, i }))
    .sort((a, b) => (a.g.bk ? bkKey(a.g.bk) : -1) - (b.g.bk ? bkKey(b.g.bk) : -1) || a.i - b.i)
    .map(({ g }) => ({ id: g.id, ko: plain(g.ko), ru: plain(g.ru), bk: g.bk ?? 'вне книги' }))
}

/** Делит список на `parts` кусков почти поровну: первым кускам достаётся по одному лишнему элементу. */
export function splitEven<T>(list: T[], parts: number): T[][] {
  const base = Math.floor(list.length / parts)
  const extra = list.length % parts
  const out: T[][] = []
  let at = 0
  for (let i = 0; i < parts; i++) {
    const size = base + (i < extra ? 1 : 0)
    out.push(list.slice(at, at + size))
    at += size
  }
  return out
}

/** n случайных (но одинаковых при каждом открытии) элементов списка. */
function pickSeeded<T>(list: T[], n: number, seed: string): T[] {
  const rnd = seededRandom(seed)
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a.slice(0, n)
}

/** Карточка темы для показа в деле: формула, главное правило и три примера (текст карточки грамматики, без разметки). */
export interface TopicInfo extends MarathonTopic {
  formula: string
  rule: string
  examples: [string, string][]
}
export function topicInfo(t: MarathonTopic): TopicInfo {
  const g = G.find(x => x.id === t.id)
  const blocks = (g?.b ?? []) as Block[]
  const text = (kind: string) => {
    const b = blocks.find(x => x[0] === kind)
    return b && typeof b[1] === 'string' ? plain(b[1]).replace(/\s+/g, ' ').trim() : ''
  }
  const examples = examplesOf(t.id).slice(0, 3)
  return { ...t, formula: text('formula'), rule: text('rule') || text('p'), examples }
}

/** Примеры карточек, которые в задании на перевод без контекста дают неверный или неоднозначный ответ (сами карточки не трогаем). */
const SKIP_EXAMPLES = new Set(['아니요. 안 했어요.'])
/** Примеры «корейский, русский» из карточки темы (все блоки с примерами), без разметки и подписи говорящего. */
export function examplesOf(id: string): [string, string][] {
  const g = G.find(x => x.id === id)
  if (!g) return []
  const out: [string, string][] = []
  for (const b of g.b as Block[]) {
    if (b[0] !== 'ex') continue
    for (const [ko, ru] of b[1]) {
      const k = plain(ko).replace(/^(가|나|A|B)\s*:\s*/, '').trim()
      const r = plain(ru).replace(/^[АБ]\s*:\s*/, '').replace(/\s*[[(][^\])]*[\])]\s*$/, '').replace(/\s*\[[^\]]*\]/g, '').trim()
      // только целые предложения: с точкой, вопросом или восклицанием, без вариантов через «/» и записей вроде «3:30»
      if (!SKIP_EXAMPLES.has(k) && !/(старшая сестра|старший брат)/.test(r) && k.length > 5 && r.length > 12 && /[.?!]$/.test(k) && /[.?!]$/.test(r) && !/[{}…~/\d]/.test(r) && !/[{}…~]/.test(k) && !out.some(x => x[0] === k)) out.push([k, r])
    }
  }
  return out
}

/** Основа слова для поиска в предложениях: у глаголов и прилагательных без «다». */
const stemOf = (k: string) => (k.endsWith('다') && k.length > 2 ? k.slice(0, -1) : k)
const PARTICLE = '(이|가|은|는|을|를|에|도|와|과|의|로|만|랑|하고)'
function hasWord(sentence: string, w: Word): boolean {
  const st = stemOf(w.k)
  if (st.length >= 2) return sentence.includes(st)
  // односложные слова ищем только целиком и с частицей, иначе «비» найдётся в «비싸요»
  return new RegExp(`(^|\\s)${st}(${PARTICLE}|\\s|$|[.?!,])`).test(sentence)
}

/**
 * Предложения дня с этими словами: сначала собственные примеры слов, потом проверенные предложения платформы,
 * где слов дня больше всего (`STUDY_TRANSLATIONS`). Без повторов, до 34 знаков.
 */
export function daySentences(words: Word[], day: string, n = 14): DaySentence[] {
  const out: { ko: string; ru: string; score: number }[] = []
  const seen = new Set<string>()
  const add = (ko: string, ru: string, score: number) => {
    if (!ko || !ru || seen.has(ko) || ko.length > 34 || ru.length < 8 || /\d/.test(ru)) return
    seen.add(ko)
    out.push({ ko, ru, score })
  }
  for (const w of words) if (w.s && STUDY_TRANSLATIONS[w.s]) add(w.s, STUDY_TRANSLATIONS[w.s]!, 3)
  for (const [ko, ru] of Object.entries(STUDY_TRANSLATIONS)) {
    const score = words.reduce((c, w) => c + (hasWord(ko, w) ? 1 : 0), 0)
    if (score >= 2) add(ko, ru, score)
  }
  const rnd = seededRandom(`mar:sent:${day}`)
  out.sort((a, b) => b.score - a.score + (rnd() - 0.5))
  return pickSeeded(out.slice(0, n * 3), n, `mar:sentpick:${day}`).map(({ ko, ru }) => ({ ko, ru }))
}


interface Draft {
  key: string
  min: number
  kind: TaskKind
  core: boolean
  title: string
  text: string
  show?: Show
  tools?: Tool[]
  assign?: Assignment
}

/** Слова и темы марафона с первого дня по указанный (для контрольных у Claude): выборка в одну строку. */
let planCache: { words: Word[][]; topics: MarathonTopic[][] } = { words: [], topics: [] }
/** Предложения для перевода, уже попавшие в задания марафона: на разных днях не повторяются. */
let grammarSeen = new Set<string>()
const wordsUpTo = (no: number) => {
  const all = planCache.words.slice(0, no).flat()
  return `выборка ${Math.min(120, all.length)} из ${all.length}: ${pickSeeded(all, 120, `mar:exam:${no}`).map(w => `${w.k} (${shortT(w)})`).join(', ')}`
}
const topicsUpTo = (no: number) =>
  planCache.topics
    .slice(0, no)
    .flat()
    .map(t => t.ko)
    .join(', ')

/** Список дел дня без времени; время расставляется потом подряд с короткими паузами. */
function draftTasks(no: number, day: string, type: MarathonDay['type'], words: Word[], batches: Word[][], topics: MarathonTopic[], sentences: DaySentence[]): Draft[] {
  const half = Math.ceil(topics.length / 2)
  const names = (from: number, to: number) => topics.slice(from, to).map(t => t.ko).join(' · ')
  const light = type === 'light'

  const warm: Draft[] =
    no === 1
      ? []
      : [{ key: 'warm', min: 20, kind: 'review', core: true, title: `Вчерашние слова: ${planCache.words[no - 2]?.length ?? 0}`, text: 'Сначала вспомни слово, потом переворачивай. Вчерашний набор возвращается через сутки: это первая ступень расписания 1–3–7 дней.', tools: [{ t: 'cards', set: 'yesterday', label: 'Карточки: вчерашние' }] }]

  const wordTask = (i: 0 | 1 | 2, label: string): Draft => ({
    key: `w${'ABC'[i]}`,
    min: light ? 25 : 35,
    kind: 'words',
    core: true,
    title: `Слова, блок ${i + 1}: ${batches[i]!.length}`,
    text: `${label} Десять минут смотри слова с примерами, потом закрой и вспоминай в карточках: сначала память, потом проверка.`.trim(),
    show: { t: 'batch', i },
    tools: [
      { t: 'cards', set: 'ABC'[i] as SetId, label: 'Вспомнить по карточкам' },
      ...(light ? [] : [{ t: 'match' as const, set: 'ABC'[i] as SetId, label: 'Найди пару' }]),
    ],
  })

  /**
   * Предложения для перевода: не меньше 10 на блок грамматики. Сначала из примеров карточек своих тем по кругу (каждая тема попадает в задание, до 12),
   * не хватает: добираем неиспользованные примеры соседнего блока дня, потом темы прошлых дней (повторение).
   */
  const blocks: [number, number][] = light ? [[0, topics.length]] : [[0, half], [half, topics.length]]
  const grammarPairs = (() => {
    const used = grammarSeen
    const own = new Map<string, [string, string][]>()
    for (const [from, to] of blocks) {
      const lists = topics.slice(from, to).map(t => examplesOf(t.id))
      const out: [string, string][] = []
      for (let i = 0; i < 40; i++) for (const l of lists) if (l[i] && out.length < 12 && !used.has(l[i]![0]) && !used.has(l[i]![1])) { out.push(l[i]!); used.add(l[i]![0]); used.add(l[i]![1]) }
      own.set(`${from}-${to}`, out)
    }
    const spare = (list: MarathonTopic[]) => list.flatMap(t => examplesOf(t.id)).filter(x => !used.has(x[0]) && !used.has(x[1]))
    const earlier = planCache.topics.slice(0, no - 1).reverse().flat()
    for (const [from, to] of blocks) {
      const out = own.get(`${from}-${to}`)!
      for (const x of [...spare(topics), ...spare(earlier)]) {
        if (out.length >= 10) break
        if (used.has(x[0]) || used.has(x[1])) continue
        out.push(x)
        used.add(x[0])
        used.add(x[1])
      }
    }
    return (from: number, to: number) => own.get(`${from}-${to}`) ?? []
  })()
  const grammar = (key: string, from: number, to: number, min: number): Draft => {
    const pairs = grammarPairs(from, to)
    return {
      key,
      min,
      kind: 'grammar',
      core: true,
      title: `Грамматика: ${names(from, to)}`,
      text: 'Прочитай правило и примеры, проговори примеры вслух. Потом закрой и переведи на корейский русские предложения из задания в тетради. Фото тетради или текст отправь Claude на проверку.',
      show: { t: 'topics', from, to },
      tools: [{ t: 'link', href: '/korean/grammar', label: 'Страница грамматики' }],
      assign: {
        mode: 'answers',
        ask: `Я перевожу на корейский предложения на темы: ${names(from, to)}. Проверь каждое: верно или ошибка, исправленный вариант, и объясни ошибку в одной строке. Если я пришлю фото тетради, прочитай по нему.`,
        items: pairs.map(x => x[1]),
        key: pairs.map(x => x[0]),
      },
    }
  }

  const sentencesTask: Draft = {
    key: 'sent',
    min: light ? 20 : 25,
    kind: 'practice',
    core: true,
    title: `Перевод на корейский: ${sentences.length} предложений дня`,
    text: 'Предложения с теми же словами, что ты учишь сегодня. Русское дано: собери корейское из слов-плиток, клавиатура не нужна.',
    tools: [{ t: 'sentences', mode: 'build', label: 'Собрать из слов' }],
  }
  const tset: Draft = {
    key: 'tset',
    min: 40,
    kind: 'practice',
    core: true,
    title: 'Перевод по грамматикам: набор для Claude',
    text: 'Набор из 12 предложений на темы дня берётся из пула платформы. Переведи в тетради, потом на странице набора нажми «Выполнено» и «Для Claude»: он проверит и ошибки попадут в сводку.',
    tools: [{ t: 'tset', label: 'Взять набор на сегодня' }],
  }
  const walk: Draft = {
    key: 'walk',
    min: 60,
    kind: 'rest',
    core: false,
    title: 'Перерыв и прогулка',
    text: 'Без экрана: на ходу проговаривай предложения дня вслух по-корейски, глядя в список (можно сфотографировать).',
    show: { t: 'sentences', n: 10 },
  }
  const match: Draft = { key: 'match', min: 15, kind: 'practice', core: false, title: 'Найди пару: все слова дня', text: 'Быстрая игра на скорость: соединяй слово и перевод, цель без ошибок.', tools: [{ t: 'match', set: 'day', label: 'Играть' }] }

  const back = (['A', 'B', 'C'] as const)[no % 3]!
  const reverse: Draft = {
    key: 'reverse',
    min: 20,
    kind: 'practice',
    core: false,
    title: 'Русский → корейский вслух',
    text: 'Видишь русское слово, вспоминаешь корейское и произносишь вслух. Писать не нужно. Переверни карточку и сверься с чтением.',
    tools: [{ t: 'cards', set: back, rev: true, label: 'Блок ' + back + ': русский → корейский' }],
  }
  const story: Draft = {
    key: 'story',
    min: 25,
    kind: 'practice',
    core: false,
    title: 'Чтение: рассказы с вопросами',
    text: 'Корейский рассказ из учебника целиком и вопрос по смыслу по-русски: выбираешь верный ответ из четырёх. После ответа виден разбор предложения, на которое он опирается. Потом тексты, где надо найти частицу, поставленную неверно.',
    tools: [
      { t: 'link', href: '/game/home?game=read&kind=stories', label: 'Рассказы и вопросы' },
      { t: 'link', href: '/game/home?game=finderr', label: 'Найди ошибки в тексте' },
    ],
  }
  const dialog: Draft = {
    key: 'dialog',
    min: 25,
    kind: 'practice',
    core: false,
    title: 'Диалоги и тексты по правилу',
    text: 'Две сценки по 4 реплики: собеседник спрашивает по-корейски, ты выбираешь верный ответ из трёх. Потом тексты, где в пропуски ставятся частицы одного правила. Писать не нужно.',
    tools: [
      { t: 'link', href: '/game/home?game=read&kind=dialogs', label: 'Диалоги: выбери ответ' },
      { t: 'link', href: '/game/home?game=ptext', label: 'Тексты по правилу' },
    ],
  }
  const evening: Draft = {
    key: 'evening',
    min: light ? 25 : 35,
    kind: 'review',
    core: true,
    title: 'Вечерний повтор по расписанию 1–3–7',
    text: 'Сначала все слова дня (слабые первыми), потом слова трёхдневной и недельной давности. Карточки сами ставят следующий срок повтора в твой прогресс.',
    tools: [
      { t: 'cards', set: 'day', label: 'Слова дня' },
      ...(no >= 4 ? [{ t: 'cards' as const, set: 'd3' as SetId, label: 'Слова 3 дня назад' }] : []),
      ...(no >= 8 ? [{ t: 'cards' as const, set: 'd7' as SetId, label: 'Слова недельной давности' }] : []),
      { t: 'cards', set: 'weak', label: 'Все слабые слова' },
    ],
  }
  const upTo = (kind: string, q: number): Draft => ({
    key: 'claude-exam',
    min: 45,
    kind: 'exam',
    core: true,
    title: `${kind} у Claude (проверка Claude)`,
    text: `${q} вопросов по всему пройденному в марафоне, Claude задаёт и проверяет.`,
    assign: {
      mode: 'chat',
      ask: `Проведи мне ${kind.toLowerCase()} из ${q} заданий по словам и грамматике марафона к этому дню. Слова марафона: ${wordsUpTo(no)}. Темы марафона к этому дню: ${topicsUpTo(no)}. Давай задания по одному: перевод слова с корейского на русский, выбор верного корейского слова или предложения из вариантов, вставь пропущенную частицу (выбор из вариантов), найди ошибку. По-корейски я писать по буквам не учился: не проси писать слова с нуля. Жди моего ответа на каждое. В конце ВЕРДИКТ и список слов и тем на повтор.`,
      items: [],
    },
  })

  if (type === 'final') {
    const big: Draft = { key: 'big', min: 90, kind: 'exam', core: true, title: 'Большой экзамен на платформе', text: 'Вкладка «Большой»: всё пройденное частями.', tools: [{ t: 'link', href: '/korean/exam?tab=big', label: 'Экзамены' }] }
    const topik: Draft = { key: 'topik', min: 60, kind: 'exam', core: false, title: 'Пробник TOPIK I', text: 'Пробный вариант на время.', tools: [{ t: 'link', href: '/korean/exam?tab=topik', label: 'TOPIK' }] }
    const mistakes: Draft = { key: 'mistakes', min: 45, kind: 'review', core: false, title: 'Разбор ошибок марафона', text: 'Всё, что накопилось за 11 дней.', tools: [{ t: 'link', href: '/korean/mistakes', label: 'Мои ошибки' }] }
    return [...warm, wordTask(0, ''), grammar('g1', 0, half, 30), wordTask(1, ''), walk, wordTask(2, ''), grammar('g2', half, topics.length, 30), sentencesTask, big, upTo('Итоговый экзамен', 30), mistakes, topik, evening]
  }
  if (light) {
    return [...warm, wordTask(0, ''), wordTask(1, ''), wordTask(2, ''), grammar('g1', 0, topics.length, 40), sentencesTask, evening]
  }
  const checkpoint: Draft = {
    key: 'checkpoint',
    min: 60,
    kind: 'exam',
    core: true,
    title: 'Контрольная точка на платформе',
    text: 'Блиц и экзамен единицы на странице «Экзамены».',
    tools: [{ t: 'link', href: '/korean/exam?tab=units', label: 'Экзамены' }],
  }
  const alt = no % 2 ? story : dialog
  if (type === 'check') {
    return [...warm, wordTask(0, ''), grammar('g1', 0, half, 30), wordTask(1, ''), walk, wordTask(2, ''), grammar('g2', half, topics.length, 30), sentencesTask, { ...tset, core: false }, checkpoint, upTo('Контрольная', 20), evening]
  }
  return [...warm, wordTask(0, ''), grammar('g1', 0, half, 30), wordTask(1, ''), walk, wordTask(2, ''), grammar('g2', half, topics.length, 30), sentencesTask, tset, match, reverse, alt, evening]
}

/** Текст для вставки в десктопное приложение Claude: условие, ключ (только для него), мои ответы и что вернуть. */
export function claudePrompt(m: MarathonDay, t: MarathonTask): string {
  const a = t.assign
  if (!a) return ''
  const lines = [
    `Проверь моё задание по корейскому (курс 서울대 한국어+ 1A/1B, праздничный марафон, день ${m.no} из ${MARATHON_DAYS}). Отвечай по-русски, коротко и по делу, без родовых форм обо мне. Писать слова по буквам по-корейски я не учился: не проси этого и не считай главной ошибкой написание отдельных букв, смотри на выбор слова, форму и порядок слов.`,
    `Не выходи за пройденное. Пройденная грамматика: ${passedTopics().map(x => x.ko).join(', ')}. Других форм не вводи и не требуй.`,
    '',
    `Задание: ${t.title.replace(/ \(проверка Claude\)/, '')}.`,
    a.ask,
  ]
  if (a.items.length) lines.push('', 'Условие:', ...a.items.map((x, i) => `${i + 1}. ${x}`))
  if (a.key?.length) lines.push('', 'Правильные варианты (только для тебя, мне не показывай до проверки):', ...a.key.map((x, i) => `${i + 1}. ${x}`))
  if (a.mode === 'answers') lines.push('', 'Мои ответы (из тетради) я пришлю следующим сообщением: фото или текст. Жди их и тогда проверяй.')
  lines.push('', a.mode === 'chat' ? 'Начни сам: задай первое задание и жди моего ответа.' : 'Что нужно: по каждому пункту «верно» или «ошибка» с коротким объяснением, исправленный вариант, оценка из 10, три слова или темы на повтор.', 'Последней строкой: ВЕРДИКТ: N/10, повторить: …')
  return lines.join('\n')
}

/** Весь марафон: набор слов, темы, предложения и расписание каждого из 11 дней. */
export function marathonPlan(): MarathonDay[] {
  const words = [...STUDY].sort((a, b) => a.n - b.n)
  const wordParts = splitEven(words, MARATHON_DAYS)
  const topicParts = splitEven(passedTopics(), MARATHON_DAYS)
  planCache = { words: wordParts, topics: topicParts }
  grammarSeen = new Set()
  return wordParts.map((ws, i) => {
    const no = i + 1
    const day = addDays(MARATHON_START, i)
    const type: MarathonDay['type'] = no === MARATHON_DAYS ? 'final' : [4, 7, 10].includes(no) ? 'check' : no === 2 || no === 3 ? 'light' : 'normal'
    const topics = topicParts[i]!
    const batches = splitEven(ws, 3)
    const sentences = daySentences(ws, day)
    let at = no === 3 ? 12 * 60 : 9 * 60 + 30
    const tasks: MarathonTask[] = draftTasks(no, day, type, ws, batches, topics, sentences).map(d => {
      const t: MarathonTask = { id: `${day}:${d.key}`, time: hm(at), min: d.min, kind: d.kind, core: d.core, title: d.title, text: d.text, ...(d.show ? { show: d.show } : {}), ...(d.tools ? { tools: d.tools } : {}), ...(d.assign ? { assign: d.assign } : {}) }
      at += d.min + (d.kind === 'rest' ? 0 : 10)
      return t
    })
    const title = type === 'final' ? 'Итоговый день' : type === 'check' ? 'Контрольная точка' : type === 'light' ? (no === 2 ? 'Новогодняя ночь: короткий день' : 'Первое января: поздний старт') : 'Рабочий день'
    return {
      day,
      no,
      type,
      title,
      goal: `${ws.length} слов и ${topics.length} темы грамматики${type === 'check' ? ', плюс проверка всего пройденного' : type === 'final' ? ', плюс большой экзамен и пробник TOPIK' : ''}`,
      words: ws,
      batches,
      range: [ws[0]?.n ?? 0, ws.at(-1)?.n ?? 0],
      topics,
      sentences,
      tasks,
      minutes: tasks.filter(t => t.kind !== 'rest').reduce((s, t) => s + t.min, 0),
      coreMinutes: tasks.filter(t => t.core && t.kind !== 'rest').reduce((s, t) => s + t.min, 0),
    }
  })
}

export const taskDone = (done: Record<string, string[]> | undefined, d: MarathonDay) => (done?.[d.day] ?? []).filter(id => d.tasks.some(t => t.id === id)).length
/** Сделано из «минимума дня». */
export const coreDone = (done: Record<string, string[]> | undefined, d: MarathonDay) => d.tasks.filter(t => t.core && (done?.[d.day] ?? []).includes(t.id)).length
export const coreTotal = (d: MarathonDay) => d.tasks.filter(t => t.core).length

/** Слова набора по номеру: блок дня, весь день, вчера, 3 и 7 дней назад. «Слабые» собирает сам экран по прогрессу. */
export function setWords(plan: MarathonDay[], m: MarathonDay, id: Exclude<SetId, 'weak'>): Word[] {
  if (id === 'A' || id === 'B' || id === 'C') return m.batches['ABC'.indexOf(id)] ?? []
  if (id === 'day') return m.words
  const back = id === 'yesterday' ? 1 : id === 'd3' ? 3 : 7
  return plan[m.no - 1 - back]?.words ?? []
}
