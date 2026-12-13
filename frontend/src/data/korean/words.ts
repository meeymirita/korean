import { CAT, CATN, RAW, SYN } from './dictionary'
import { norm } from './render'

export interface Word {
  n: number
  k: string
  r: string
  t: string
  s: string
  /** нормализованные поля для поиска */
  ft: string
  fr: string
  fs: string
  /** категории слова */
  c: string[]
}

const W2C: Record<string, string[]> = {}
Object.entries(CAT).forEach(([c, list]) => list.forEach(w => (W2C[w] = W2C[w] || []).push(c)))

/**
 * Однокоренные и близкие слова: общая основа (먹다 и 먹이, 학교 и 학교생활), общее начало из двух слогов, общее слово в переводе.
 * Общей темы и одного общего слога мало: так в список попадали бы случайные слова (아이 и 아침).
 * Само слово в список не входит, самые близкие первыми.
 */
export function relatedWords(w: Word, limit = 6): Word[] {
  const stem = (k: string) => k.replace(/다$/, '')
  const mine = stem(w.k)
  const tr = new Set(tokens(w.ft))
  return D.filter(d => d.n !== w.n)
    .map(d => {
      const other = stem(d.k)
      const [short, long] = mine.length <= other.length ? [mine, other] : [other, mine]
      let s = 0
      if (short.length >= 2 && long.includes(short)) s += 6
      else if (short.length === 1 && long.startsWith(short)) s += 3
      let p = 0
      while (p < mine.length && p < other.length && mine[p] === other[p]) p++
      if (p >= 2 && s < 6) s += 5
      s += 3 * tokens(d.ft).filter(t => tr.has(t)).length
      if (s && d.c.some(c => w.c.includes(c))) s += 1
      return [s, d] as const
    })
    .filter(([s]) => s >= 5)
    .sort((a, b) => b[0] - a[0] || a[1].n - b[1].n)
    .slice(0, limit)
    .map(([, d]) => d)
}

export const D: Word[] = RAW.map(d => ({
  ...d,
  ft: norm(d.t),
  fr: norm(d.r),
  fs: norm(d.s),
  c: W2C[d.k] || [],
}))

export { CATN }

/** Запрос → слова поиска (с учётом форм глаголов: «ем» → «есть»). */
export const parseQuery = (raw: string) =>
  norm(raw)
    .split(/\s+/)
    .filter(Boolean)
    .map(w => SYN[w] || w)

/**
 * Насколько слово подходит запросу. `strict` (страница «Слова») убирает случайные совпадения: слово в середине перевода, чтения и
 * в предложении считается только для запроса от трёх знаков (одна-две буквы есть в сотне слов случайно), а слово, найденное лишь
 * в чужом примере, не считается совсем («школа» не тянет все слова, в чьём примере есть «школа»).
 */
export function score(d: Word, qs: string[], strict = false) {
  let tot = 0
  for (const q of qs) {
    let s = 0
    const words = d.ft.split(/[^а-яa-z0-9ё]+/).filter(Boolean)
    if (d.ft === q || words.includes(q)) s = 100
    else if (words.some(w => w.startsWith(q))) s = 70
    else if (d.k === q) s = 95
    else if (d.k.startsWith(q)) s = 80
    else if (d.k.includes(q)) s = 50
    else if (d.fr === q) s = 90
    else if (d.fr.startsWith(q)) s = 60
    else if ((!strict || q.length >= 3) && d.ft.includes(q)) s = 40
    else if ((!strict || q.length >= 3) && d.fr.includes(q)) s = 30
    else if (!strict && (d.fs.includes(q) || d.s.includes(q))) s = 10
    if (!s) return 0
    tot += s
  }
  return tot
}

/** Уникальные предложения из словаря. */
export const SE: Word[] = (() => {
  const seen = new Set<string>()
  const out: Word[] = []
  D.forEach(d => {
    if (d.s && !seen.has(d.s)) {
      seen.add(d.s)
      out.push(d)
    }
  })
  return out
})()

const tokens = (t: string) => t.split(/[^а-яa-z0-9ё]+/).filter(w => w.length > 2)

/**
 * Похожие слова для подсказки в словаре: из той же темы, с общими слогами (например, 학생 и 학교) или общим словом в переводе
 * («старший брат» и «старший»). Самые похожие первыми, при равенстве меньший номер; само слово в список не попадает.
 */
export function similarWords(w: Word, limit = 6): Word[] {
  const syl = new Set([...w.k])
  const tr = new Set(tokens(w.ft))
  return D.filter(d => d.n !== w.n)
    .map(d => {
      let s = 0
      s += 2 * d.c.filter(c => w.c.includes(c)).length
      s += 3 * [...new Set([...d.k])].filter(ch => syl.has(ch)).length
      s += 3 * tokens(d.ft).filter(t => tr.has(t)).length
      return [s, d] as const
    })
    .filter(([s]) => s >= 3)
    .sort((a, b) => b[0] - a[0] || a[1].n - b[1].n)
    .slice(0, limit)
    .map(([, d]) => d)
}
