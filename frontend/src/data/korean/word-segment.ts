import type { Segment } from './parse'
import { TENSES } from './tenses'
import { D, type Word } from './words'

/** Слово словаря по словарной форме (у омонимов первое). */
const BY_K = new Map<string, Word>()
for (const d of D) if (!BY_K.has(d.k)) BY_K.set(d.k, d)

export const wordByK = (k: string): Word | undefined => BY_K.get(k)

/**
 * Что открыть по нажатию на карточку разбора: слово словаря и, если нажали на форму глагола («맛있었어요»), номер времени
 * (0 — настоящее, 1 — прошедшее, 2 — будущее). Для частиц, окончаний, имён и слов вне словаря ответа нет.
 */
export function wordOfSegment(s: Pick<Segment, 'type' | 'text' | 'lemma'>): { word: Word; tense?: number } | null {
  if ((s.type !== 'word' && s.type !== 'verb') || !s.lemma) return null
  const word = BY_K.get(s.lemma)
  if (!word) return null
  const f = TENSES[word.k]?.f
  const i = f ? f.findIndex(x => x === s.text || x.replace(/ 거예요$/, '') === s.text) : -1
  return i >= 0 ? { word, tense: i } : { word }
}
