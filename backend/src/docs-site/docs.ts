/** Документация проекта для страницы /korean/docs: данные из docs.data.ts (создаёт scripts/build-docs-site.mjs), список, файл и поиск по тексту. */
import { DOCS_JSON } from './docs.data.js'

export interface DocHeading {
  level: number
  id: string
  text: string
}
export interface Doc {
  id: string
  title: string
  group: string
  html: string
  headings: DocHeading[]
}
export interface SearchHit {
  id: string
  title: string
  group: string
  snippet: string
  hits: number
}

let cache: { docs: Doc[]; order: string[]; text: Map<string, string> } | null = null

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

export function data() {
  if (!cache) {
    const parsed = JSON.parse(DOCS_JSON) as { docs: Doc[]; order: string[] }
    cache = { ...parsed, text: new Map(parsed.docs.map(d => [d.id, plain(d.html)])) }
  }
  return cache
}

/** Меню без самих текстов. */
export function list() {
  const { docs, order } = data()
  return { order, docs: docs.map(({ id, title, group, headings }) => ({ id, title, group, headings })) }
}

export const find = (id: string) => data().docs.find(d => d.id === id) ?? null

/** Поиск: все слова запроса должны встретиться в файле; выше те, где больше совпадений и слово есть в заголовке. */
export function search(q: string, limit = 30): SearchHit[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length || q.trim().length < 2) return []
  const { docs, text } = data()
  const out: (SearchHit & { score: number })[] = []
  for (const d of docs) {
    const body = text.get(d.id) ?? ''
    const low = body.toLowerCase()
    const head = d.title.toLowerCase()
    if (!words.every(w => low.includes(w) || head.includes(w))) continue
    let hits = 0
    for (const w of words) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) hits++
    const at = low.indexOf(words[0]!)
    const from = Math.max(0, at - 70)
    const snippet = (from > 0 ? '…' : '') + body.slice(from, from + 180).trim() + (from + 180 < body.length ? '…' : '')
    out.push({ id: d.id, title: d.title, group: d.group, snippet, hits, score: Math.min(hits, 50) + words.filter(w => head.includes(w)).length * 100 })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score: _s, ...h }) => h)
}
