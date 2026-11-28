import { shuffle } from '@/game/util'
import { STUDY } from './study'
import { picUrl } from './word-pics'
import type { Word } from './words'

/**
 * «Угадай по картинке»: показано корейское слово, нужно найти его картинку среди шести.
 * Слова берутся из `STUDY` (у которых есть картинка), лишние картинки: сначала слова из той же темы, потом любые; одинаковых переводов в раунде нет.
 */
export const PIC_ROUND = 10
export const PIC_OPTIONS = 6

export interface PicOption {
  k: string
  url: string
}
export interface PicRound {
  word: Word
  options: PicOption[]
  /** номер верной картинки среди `options` */
  correct: number
}

const pool = (): Word[] => STUDY.filter(w => picUrl(w.k))

/** Одна задача: слово `w` и ещё `PIC_OPTIONS - 1` картинок других слов (разные переводы, сначала из той же темы). */
export function picRound(w: Word, all: readonly Word[] = pool()): PicRound {
  const same = shuffle(all.filter(o => o.k !== w.k && o.t !== w.t && o.c.some(c => w.c.includes(c))))
  const rest = shuffle(all.filter(o => o.k !== w.k && o.t !== w.t && !same.includes(o)))
  const picks: Word[] = []
  for (const o of [...same, ...rest]) {
    if (picks.length >= PIC_OPTIONS - 1) break
    if (!picks.some(p => p.t === o.t) && picUrl(o.k) !== picUrl(w.k)) picks.push(o)
  }
  const options = shuffle([w, ...picks]).map(x => ({ k: x.k, url: picUrl(x.k) }))
  return { word: w, options, correct: options.findIndex(o => o.k === w.k) }
}

/** Серия из `n` задач: сначала слова, в которых ошибались (`weak`), потом случайные; слова не повторяются. */
export function picRounds(n = PIC_ROUND, weak: readonly string[] = []): PicRound[] {
  const all = pool()
  const first = weak.flatMap(k => all.filter(w => w.k === k))
  const rest = shuffle(all.filter(w => !weak.includes(w.k)))
  return [...shuffle(first), ...rest].slice(0, n).map(w => picRound(w, all))
}
