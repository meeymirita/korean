/**
 * Короткое описание темы учебника → готовый урок с заданиями (`lessonFromSpec`). Данные по теме: формула, правило, примеры из книги
 * с выделенной в скобках `[…]` изучаемой формой и перевод, похожие неверные формы (`bad`) и типичные ошибки (`err`).
 * Задания строятся из примеров сами: вставить форму (выбор или ввод), собрать предложение, найти пары, найти ошибку.
 * Так тема добавляется только данными, а задания верны по построению: ответ всегда взят из примера книги.
 */
import type { BuildTask, ChooseTask, KguLesson, KguPart, KguTable, KguTask, MatchTask, TypeTask } from './kguPractice'

export interface KguEx {
  /** предложение; изучаемая форма в скобках: `옷을 [사러] 시장에 가요.` */
  ko: string
  ru: string
  /** похожие неверные формы вместо выделенной (две-три): получается задание на выбор, без них на ввод */
  bad?: string[]
  /** подсказка к вводу: исходная форма слова */
  hint?: string
  /** другие верные ответы при вводе (если в этом месте возможна и другая форма) */
  also?: string[]
  /** слова перед последним можно переставлять (свободный порядок слов): при сборке принимаются все такие порядки */
  free?: boolean
  /** не использовать в задании «собери предложение» */
  noBuild?: boolean
  /** пояснение после ответа, если нужно своё */
  why?: string
  /**
   * разбор по частям: `часть=пояснение | часть=пояснение`; перед частью `*` подсвечивает изучаемое, `w: p: v: a: e: n:` задают вид
   * (слово, частица, глагол, прилагательное, окончание, реплика); без вида частицы и «ко:» узнаются сами, остальное считается словом
   */
  parse?: string
}

export interface KguErr {
  /** неверное предложение */
  wrong: string
  /** то же, исправленное */
  right: string
  why: string
}

export interface KguSpec {
  formula: string
  rule: string[]
  ex: KguEx[]
  err?: KguErr[]
  /** таблицы урока (из карточки и добавочные) */
  tables?: KguTable[]
  source: string
}

const PARTICLES = new Set(['은', '는', '이', '가', '을', '를', '에', '에서', '도', '만', '와', '과', '하고'])
const KINDS: Record<string, KguPart['kind']> = { w: 'word', p: 'particle', v: 'verb', a: 'adj', e: 'ending', n: 'note' }

/** Разбирает запись `parse` в части; сначала в тесте проверяется, что части вместе дают предложение. */
export function parseParts(src: string): KguPart[] {
  return src.split(' | ').map(item => {
    let t = item.trim()
    const hit = t.startsWith('*')
    if (hit) t = t.slice(1)
    const eq = t.indexOf('=')
    const left = t.slice(0, eq)
    const m = /^([wpvaen]):(.+)$/.exec(left)
    const text = m ? m[2]! : left
    const kind = m ? KINDS[m[1]!]! : text.endsWith(':') ? 'note' : PARTICLES.has(text) ? 'particle' : 'word'
    return { text, kind, gloss: t.slice(eq + 1).trim(), ...(hit ? { hit } : {}) }
  })
}

function permutations<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a]
  return a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]))
}

const GAP = /\[([^\]]+)\]/
/** Предложение без пробелов и знаков (как `normalizeAnswer` в `kguPractice.ts`, который сам импортирует этот файл: свой вариант, чтобы не было круговой связи). */
const norm = (s: string) => s.normalize('NFC').replace(/[\s.,!?·~'"«»()-]/g, '').toLowerCase()
export const plainKo = (s: string) => s.replace(/[[\]]/g, '')

function gapTask(e: KguEx): ChooseTask | TypeTask | null {
  const m = GAP.exec(e.ko)
  if (!m) return null
  const target = m[1]!
  const q = `${e.ko.replace(GAP, '___')} — ${e.ru}`
  const why = e.why ?? `Правильно: ${plainKo(e.ko)} (${e.ru})`
  if (e.bad && e.bad.length >= 2) return { k: 'choose', label: 'Выбери форму', q, opts: [target, ...e.bad], a: 0, why }
  return { k: 'type', label: 'Вставь слово', q, a: [target, ...(e.also ?? [])], hint: e.hint, why }
}

/** Из описания темы собирает урок: порядок видов заданий перемешан, чтобы подряд не шли одинаковые. */
export function lessonFromSpec(s: KguSpec): KguLesson {
  const gaps = s.ex.map(gapTask).filter((t): t is ChooseTask | TypeTask => t !== null)
  const buildable = s.ex.filter(e => {
    const words = plainKo(e.ko).split(/\s+/)
    return !e.noBuild && words.length >= 3 && words.length <= 6 && new Set(words).size === words.length && !/[.?!]\s/.test(plainKo(e.ko))
  })
  const builds: BuildTask[] = buildable.slice(0, 2).map(e => {
    const parts = plainKo(e.ko).split(/\s+/)
    const alt = e.free ? permutations(parts.slice(0, -1)).map(p => [...p, parts[parts.length - 1]!]).filter(p => p.join(' ') !== parts.join(' ')) : undefined
    return { k: 'build', ru: e.ru, parts, alt, why: `Как в книге: ${plainKo(e.ko)}` }
  })
  const seen = new Set<string>()
  const matchEx = s.ex.filter(e => {
    const keys = [e.ru.replace(/\s*\(.*\)\s*$/, ''), plainKo(e.ko)]
    if (keys.some(k => seen.has(k))) return false
    keys.forEach(k => seen.add(k))
    return true
  }).slice(0, 4)
  const match: MatchTask[] = matchEx.length >= 3 ? [{ k: 'match', q: 'Соедини перевод с корейским предложением', pairs: matchEx.map(e => [e.ru, plainKo(e.ko)] as [string, string]), why: 'Все предложения взяты из примеров книги.' }] : []
  const plains = s.ex.map(e => plainKo(e.ko))
  const errs: ChooseTask[] = (s.err ?? []).map(e => {
    // другие примеры как неверные варианты; тот же пример, что верный ответ (отличается только точкой), не берётся: иначе два одинаковых варианта
    const same = new Set([e.wrong, e.right].map(norm))
    const others = plains.filter(p => !same.has(norm(p))).slice(0, 2)
    return { k: 'choose', label: 'Найди ошибку', q: 'Какое предложение неверное?', opts: [e.wrong, e.right, ...others], a: 0, why: `${e.why} Правильно: ${e.right}` }
  })
  const tasks: KguTask[] = [
    ...gaps.slice(0, 2),
    ...builds.slice(0, 1),
    ...gaps.slice(2),
    ...match,
    ...errs,
    ...builds.slice(1),
  ]
  return { formula: s.formula, rule: s.rule, examples: s.ex.map(e => (e.parse ? [plainKo(e.ko), e.ru, parseParts(e.parse)] : [plainKo(e.ko), e.ru]) as [string, string, KguPart[]?]), tasks, ...(s.tables?.length ? { tables: s.tables } : {}), source: s.source }
}
