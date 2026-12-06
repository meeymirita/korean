/**
 * «Слова урока»: 10–25 слов из словаря владельца (`STUDY`), которые стоит выучить вместе с темой. Сначала идут слова из самих примеров урока,
 * остальные добираются случайно. Набор зависит только от номера урока и никогда не меняется: на этих словах строятся 15–25 заданий (`wordTasks`).
 */
import { seededRandom } from '@/lib/seeded'
import { STUDY, STUDY_TRANSLATIONS } from './study'
import type { ChooseTask, KguTask, MatchTask, TypeTask } from './kguPractice'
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
export function lessonWords(id: string, sentences: string[]): Word[] {
  const rnd = seededRandom(id)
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

/** Перемешивание от зерна: задания одного урока всегда в одном порядке. */
function shuffled<T>(a: T[], rnd: () => number): T[] {
  const r = [...a]
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[r[i], r[j]] = [r[j]!, r[i]!]
  }
  return r
}

export const WORD_TASKS_MIN = 15
export const WORD_TASKS_MAX = 25

/**
 * Задания на слова урока: сначала каждое слово один раз («слово → перевод» и «перевод → слово» вперемешку), потом второй проход
 * (пропуск в предложении из словаря, если слово стоит в нём целиком, иначе ввод), две серии пар. Всего 15–25 (не меньше числа слов).
 * Неверные варианты берутся из слов этого же урока, поэтому ответ всегда один: переводы у вариантов разные.
 */
export function wordTasks(id: string, words: Word[]): KguTask[] {
  if (words.length < 6) return []
  const rnd = seededRandom(`${id}:tasks`)
  const order = shuffled(words, rnd)
  const others = (w: Word) => shuffled(order.filter(x => x.n !== w.n && shortRu(x) !== shortRu(w) && x.k !== w.k), rnd).slice(0, 3)
  const first: KguTask[] = order.map((w, i): ChooseTask => {
    const bad = others(w)
    return i % 2 === 0
      ? { k: 'choose', label: 'Слово урока: перевод', q: `${w.k} — это…`, opts: [shortRu(w), ...bad.map(shortRu)], a: 0, why: `${w.k} — ${w.t}` }
      : { k: 'choose', label: 'Слово урока: по-корейски', q: `Как по-корейски: ${shortRu(w)}?`, opts: [w.k, ...bad.map(x => x.k)], a: 0, why: `${w.k} — ${w.t}` }
  })
  const second: KguTask[] = shuffled(order, rnd).map((w): ChooseTask | TypeTask => {
    const ru = STUDY_TRANSLATIONS[w.s]
    if (ru && w.s.includes(w.k) && w.s.split(w.k).length === 2) {
      const bad = others(w)
      return { k: 'choose', label: 'Слово урока: вставь слово', q: `${w.s.replace(w.k, '___')} — ${ru}`, opts: [w.k, ...bad.map(x => x.k)], a: 0, why: `Правильно: ${w.s} (${ru})` }
    }
    return { k: 'type', label: 'Слово урока: впиши', q: `Напиши по-корейски: ${shortRu(w)}`, a: [w.k], hint: `начинается с «${w.k[0]}»`, why: `${w.k} — ${w.t}` }
  })
  const pairsOf = (ws: Word[]): MatchTask => ({ k: 'match', q: 'Слова урока: соедини перевод со словом', pairs: ws.map(w => [shortRu(w), w.k] as [string, string]), why: 'Все слова из набора этого урока.' })
  const uniq = order.filter((w, i, a) => a.findIndex(x => shortRu(x) === shortRu(w)) === i)
  const matches: MatchTask[] = [uniq.slice(0, 5), uniq.slice(5, 10)].filter(c => c.length === 5).map(pairsOf)
  const total = Math.min(WORD_TASKS_MAX, Math.max(WORD_TASKS_MIN, words.length + 3 + Math.floor(rnd() * 5)))
  const body = [...first, ...second].slice(0, Math.max(0, total - matches.length))
  const half = Math.floor(body.length / 2)
  return [...(matches[0] ? [matches[0]] : []), ...body.slice(0, half), ...(matches[1] ? [matches[1]] : []), ...body.slice(half)]
}
