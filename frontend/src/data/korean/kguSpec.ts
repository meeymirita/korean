/**
 * Короткое описание темы учебника → готовый урок с заданиями (`lessonFromSpec`). Данные по теме: формула, правило, примеры из книги
 * с выделенной в скобках `[…]` изучаемой формой и перевод, похожие неверные формы (`bad`) и типичные ошибки (`err`).
 * Задания строятся из примеров сами: вставить форму (выбор или ввод), собрать предложение, найти пары, найти ошибку.
 * Так тема добавляется только данными, а задания верны по построению: ответ всегда взят из примера книги.
 */
import type { BuildTask, ChooseTask, KguLesson, KguTask, MatchTask, TypeTask } from './kguPractice'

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
  /** пояснение после ответа, если нужно своё */
  why?: string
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
  source: string
}

const GAP = /\[([^\]]+)\]/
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
    const n = plainKo(e.ko).split(/\s+/).length
    return n >= 3 && n <= 7
  })
  const builds: BuildTask[] = buildable.slice(0, 2).map(e => ({ k: 'build', ru: e.ru, parts: plainKo(e.ko).split(/\s+/), why: `Как в книге: ${plainKo(e.ko)}` }))
  const matchEx = s.ex.slice(0, 4)
  const match: MatchTask[] = matchEx.length >= 3 ? [{ k: 'match', q: 'Соедини перевод с корейским предложением', pairs: matchEx.map(e => [e.ru, plainKo(e.ko)] as [string, string]), why: 'Все предложения взяты из примеров книги.' }] : []
  const plains = s.ex.map(e => plainKo(e.ko))
  const errs: ChooseTask[] = (s.err ?? []).map(e => {
    const others = plains.filter(p => p !== e.wrong && p !== e.right).slice(0, 2)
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
  return { formula: s.formula, rule: s.rule, examples: s.ex.map(e => [plainKo(e.ko), e.ru] as [string, string]), tasks, source: s.source }
}
