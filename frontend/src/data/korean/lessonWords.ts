/**
 * «Слова урока»: 10–25 слов из словаря владельца (`STUDY`), которые стоит выучить вместе с темой. Сначала идут слова из самих примеров урока,
 * остальные добираются случайно. Набор стабилен для урока и «круга» (`round`): пока не нажали «другие слова», он не меняется между заходами.
 */
import { seededRandom } from '@/lib/seeded'
import { STUDY } from './study'
import { analyze } from './parse'
import { wordOfSegment } from './word-segment'
import type { Word } from './words'

export const LESSON_WORDS_MIN = 10
export const LESSON_WORDS_MAX = 25

/** Слова, которые встречаются в предложениях урока (по общему разбору предложений), без повторов. */
export function wordsInSentences(sentences: string[]): Word[] {
  const seen = new Set<number>()
  const out: Word[] = []
  for (const s of sentences) {
    for (const seg of analyze(s)) {
      const w = wordOfSegment(seg)?.word
      // слово точно есть в предложении (основа без -다), а не придумано разбором: иначе в набор попадают «점» и «만» из ничего
      const stem = w?.k.endsWith('다') ? w.k.slice(0, -1) : w?.k
      if (w && stem && s.includes(stem) && !seen.has(w.n) && STUDY.some(d => d.n === w.n)) {
        seen.add(w.n)
        out.push(w)
      }
    }
  }
  return out
}

/** Набор слов урока: свои слова первыми, потом случайные из `STUDY`; число слов 10–25 от зерна. */
export function lessonWords(id: string, sentences: string[], round = 0): Word[] {
  const rnd = seededRandom(`${id}:${round}`)
  const want = LESSON_WORDS_MIN + Math.floor(rnd() * (LESSON_WORDS_MAX - LESSON_WORDS_MIN + 1))
  const own = wordsInSentences(sentences)
  // свои слова тоже перемешиваем, чтобы при большом числе в наборе были разные
  const pool = [...own].sort(() => rnd() - 0.5).slice(0, want)
  const taken = new Set(pool.map(w => w.n))
  const rest = STUDY.filter(d => !taken.has(d.n) && d.t && !/\s/.test(d.k))
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[rest[i], rest[j]] = [rest[j]!, rest[i]!]
  }
  return [...pool, ...rest.slice(0, want - pool.length)]
}

/** Короткий перевод для плитки: до первой запятой или точки с запятой (`t` перевод, `r` русское чтение). */
export const shortRu = (w: Word) => w.t.replace(/\s*[(（].*$/, '').split(/[;,]/)[0]!.trim()
