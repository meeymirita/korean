/**
 * Интервальное повторение (облегчённый SM-2): по ответу считает серию, лёгкость и интервал слова.
 * Те же правила на сервере (`backend/src/progress/srs.ts`), паритет следит `tests/parity.test.mjs`.
 * Слова без `ease` и `ivl` (старые данные) считаются по ступеням `STEPS`, как раньше.
 */

/** Ступени первых повторений, дней: по серии верных ответов подряд (0 — сразу). */
export const STEPS = [0, 1, 3, 7, 14, 30]
/** Лёгкость по умолчанию, в сотых (250 = ×2,5) и нижний предел. */
export const DEFAULT_EASE = 250
export const MIN_EASE = 130
/** Самый длинный интервал, дней. */
export const MAX_IVL = 180
/** На сколько дней «знаю на самом деле» убирает слово из повторения. */
export const HOLD_DAYS = 60

/** Предложения и примеры повторяются по тому же расписанию, но хранятся с этим префиксом ключа и в счёт выученных слов не идут. */
export const CARD_PREFIX = 's:'
export const isCardKey = (k: string) => k.startsWith(CARD_PREFIX)

/** again — не помню, hard — вспомнил с трудом, good — помню. */
export type Rating = 'again' | 'hard' | 'good'

export interface SrsState {
  /** верных ответов подряд */
  streak: number
  ease?: number
  /** интервал до следующего повторения, дней */
  ivl?: number
}

const step = (streak: number) => STEPS[Math.max(0, Math.min(streak, STEPS.length - 1))]!

/** Текущий интервал слова, дней. */
export const ivlOf = (s: SrsState) => s.ivl ?? step(s.streak)

/** Новое состояние после ответа. «Трудно» серию не растит и не сбрасывает, «не помню» снимает одну ступень (как раньше). */
export function rate(s: SrsState, rating: Rating): Required<SrsState> {
  const ease = s.ease ?? DEFAULT_EASE
  const prev = ivlOf(s)
  if (rating === 'again') {
    const streak = Math.max(0, s.streak - 1)
    return { streak, ease: Math.max(MIN_EASE, ease - 20), ivl: step(streak) }
  }
  if (rating === 'hard') {
    return { streak: s.streak, ease: Math.max(MIN_EASE, ease - 15), ivl: Math.min(MAX_IVL, Math.max(1, Math.round(prev * 1.2))) }
  }
  const streak = s.streak + 1
  const grown = Math.round((prev * ease) / 100)
  const ivl = streak <= 2 ? step(streak) : Math.min(MAX_IVL, Math.max(step(streak), grown, prev + 1))
  return { streak, ease, ivl }
}
