/**
 * Запросы владельца в поиске страницы «Слова»: что искал, на каком слове остановился и сколько раз.
 * Чистая логика без браузера (хранение в `composables/useWordSearches.ts`), поэтому её проверяет обычный тест.
 */
export interface SearchEntry {
  /** что напечатано, как есть (регистр сохраняется для показа) */
  q: string
  /** слово, которое вышло первым */
  k: string
  /** его перевод */
  ru: string
  /** сколько раз искал */
  n: number
  /** когда в последний раз, мс */
  last: number
}

export const MAX_SEARCHES = 200
/** Повтор того же запроса в пределах этого времени (мс) не накручивает счётчик: человек не ушёл, а дописывал или правил. */
export const REPEAT_MS = 60_000
/** Столько раз надо найти слово, чтобы оно считалось «частым». */
export const FREQUENT_FROM = 2

export const normQ = (q: string) => q.trim().toLowerCase().replace(/\s+/g, ' ')

/** Один запрос записан; новая запись всегда первая по времени. */
export function addSearch(list: SearchEntry[], q: string, k: string, ru: string, now: number): SearchEntry[] {
  const key = normQ(q)
  if (!key || !k) return list
  const old = list.find(e => normQ(e.q) === key)
  const repeat = !!old && now - old.last < REPEAT_MS
  const next: SearchEntry = { q: q.trim().replace(/\s+/g, ' '), k, ru, n: (old?.n ?? 0) + (repeat ? 0 : 1), last: now }
  return [next, ...list.filter(e => e !== old)].slice(0, MAX_SEARCHES)
}

export const removeSearch = (list: SearchEntry[], q: string) => list.filter(e => normQ(e.q) !== normQ(q))

const byFreq = (a: SearchEntry, b: SearchEntry) => b.n - a.n || b.last - a.last
const byTime = (a: SearchEntry, b: SearchEntry) => b.last - a.last

export const frequentSearches = (list: SearchEntry[], limit: number) => list.filter(e => e.n >= FREQUENT_FROM).sort(byFreq).slice(0, limit)

export function recentSearches(list: SearchEntry[], limit: number, skip: SearchEntry[] = []) {
  const hide = new Set(skip.map(e => normQ(e.q)))
  return list.filter(e => !hide.has(normQ(e.q))).sort(byTime).slice(0, limit)
}

/** Строка подсказки: свой прошлый запрос или слово словаря. */
export interface Suggest {
  id: string
  q: string
  k: string
  ru: string
  /** сколько раз искал (у слов словаря нет) */
  n?: number
  /** можно убрать из истории */
  own: boolean
}
export interface SuggestSection { title: string; items: Suggest[] }

const own = (e: SearchEntry): Suggest => ({ id: `q:${normQ(e.q)}`, q: e.q, k: e.k, ru: e.ru, n: e.n, own: true })

/**
 * Что показать под полем поиска.
 * Поле пустое: «Часто ищу» и «Недавно». Печатаешь: свои прошлые запросы, начинающиеся так же, потом подходящие слова словаря
 * и однокоренные к самому подходящему из них (`related`).
 */
export function buildSuggest(list: SearchEntry[], query: string, words: { k: string; t: string }[], related: { k: string; t: string }[] = [], limits = { frequent: 8, recent: 8, own: 5, words: 6, related: 6 }): SuggestSection[] {
  const typed = normQ(query)
  const out: SuggestSection[] = []
  if (!typed) {
    const top = frequentSearches(list, limits.frequent)
    if (top.length) out.push({ title: 'Часто ищу', items: top.map(own) })
    const recent = recentSearches(list, limits.recent, top)
    if (recent.length) out.push({ title: 'Недавно', items: recent.map(own) })
    return out
  }
  const mine = list
    .filter(e => normQ(e.q) !== typed && (normQ(e.q).startsWith(typed) || e.k.startsWith(query.trim())))
    .sort(byFreq)
    .slice(0, limits.own)
  if (mine.length) out.push({ title: 'Твои запросы', items: mine.map(own) })
  const seen = new Set(mine.map(e => e.k))
  const found = words.filter(w => !seen.has(w.k)).slice(0, limits.words)
  if (found.length) out.push({ title: 'Слова', items: found.map(w => ({ id: `w:${w.k}`, q: w.k, k: w.k, ru: w.t, own: false })) })
  const shown = new Set([...seen, ...found.map(w => w.k)])
  const near = related.filter(w => !shown.has(w.k)).slice(0, limits.related)
  if (near.length) out.push({ title: 'Однокоренные и похожие', items: near.map(w => ({ id: `r:${w.k}`, q: w.k, k: w.k, ru: w.t, own: false })) })
  return out
}

/** Читает сохранённое: всё лишнее и битое молча отбрасывается. */
export function cleanSearches(raw: unknown): SearchEntry[] {
  if (!Array.isArray(raw)) return []
  const out: SearchEntry[] = []
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue
    const { q, k, ru, n, last } = r as Record<string, unknown>
    if (typeof q !== 'string' || typeof k !== 'string' || !normQ(q) || !k) continue
    out.push({ q: q.slice(0, 80), k: k.slice(0, 60), ru: typeof ru === 'string' ? ru.slice(0, 80) : '', n: Number.isFinite(n) && (n as number) > 0 ? Math.floor(n as number) : 1, last: Number.isFinite(last) ? (last as number) : 0 })
  }
  return out.slice(0, MAX_SEARCHES)
}
