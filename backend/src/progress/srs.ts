/** Те же правила расписания повторения, что на сайте (`frontend/src/lib/srs.ts`): изменив одно, измени и другое, паритет проверяет `tests/parity.test.mjs`. */
export const STEPS = [0, 1, 3, 7, 14, 30]
export const DEFAULT_EASE = 250
export const MIN_EASE = 130
export const MAX_IVL = 180
export const HOLD_DAYS = 60

/** Ключ предложения в таблице слов (как `CARD_PREFIX` на сайте): выученным словом оно не считается. */
export const CARD_PREFIX = 's:'
export const isCardKey = (k: string) => k.startsWith(CARD_PREFIX)

export type Rating = 'again' | 'hard' | 'good'

export interface SrsState {
  streak: number
  ease?: number
  ivl?: number
}

const step = (streak: number) => STEPS[Math.max(0, Math.min(streak, STEPS.length - 1))]!

export const ivlOf = (s: SrsState) => s.ivl ?? step(s.streak)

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
