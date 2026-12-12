import { KNOWN_STREAK, type ProgressData, type WordStat } from '@/stores/progress'
import { D, type Word } from './korean/words'
import { makeTask, shuffle, type Task } from './korean/tasks'
import { ruleGroupOf, weakLink } from '@/data/charts'

export interface MistakeWord {
  word: Word
  stat: WordStat
  /** доля неверных ответов, 0–1 */
  rate: number
  /** слово уже выучено (набрано 5 очков), но раньше с ним были ошибки */
  learned: boolean
}

/**
 * Слова, в которых были ошибки: сначала где ошибок больше всего, при равенстве где выше доля неверных.
 * Слова без ошибок и чужие ключи (не из словаря) не попадают.
 */
export function mistakeWords(p: ProgressData, limit = Infinity): MistakeWord[] {
  const byK = new Map(D.map(d => [d.k, d]))
  const out: MistakeWord[] = []
  for (const [k, stat] of Object.entries(p.words)) {
    const word = byK.get(k)
    if (!word || stat.bad <= 0) continue
    out.push({ word, stat, rate: stat.bad / (stat.ok + stat.bad), learned: stat.streak >= KNOWN_STREAK })
  }
  return out.sort((a, b) => b.stat.bad - a.stat.bad || b.rate - a.rate || a.word.n - b.word.n).slice(0, limit)
}

/** Быстрая тренировка только по ошибочным словам: по одному заданию на слово, типы чередуются. */
export function mistakeTasks(p: ProgressData, n = 10, pool = 30): Task[] {
  const words = shuffle(mistakeWords(p, pool).map(m => m.word)).slice(0, n)
  const out: Task[] = []
  for (const w of words) {
    for (const kind of shuffle(['tr', 'back', 'read', 'blank'] as const)) {
      const t = makeTask(kind, w, out.length)
      if (t) {
        out.push(t)
        break
      }
    }
  }
  return out
}

export interface DiaryExample {
  q: string
  /** верный ответ */
  a?: string
  /** что выбрал */
  y?: string
}

export interface DiaryRow {
  id: string
  label: string
  bad: number
  total: number
  /** доля ошибок, % */
  share: number
  /** последние разные ошибки (до трёх): вопрос, верный ответ, что выбрал */
  examples: DiaryExample[]
  link: ReturnType<typeof weakLink>
}

/**
 * «Дневник ошибок по темам»: за последние `days` дней ответы с пометкой правила (`d.g`) собираются по правилам и режимам,
 * сначала те, где ошибок больше всего. У каждого последние ошибки как примеры и ссылка «потренировать».
 * Правило без ошибок в дневник не попадает; ответы без пометки правила (слова в «Повторении») здесь не учитываются, они в списке слов.
 */
export function mistakeDiary(log: ProgressData['log'], days = 30, limit = 12, now = Date.now()): DiaryRow[] {
  const since = now - days * 86_400_000
  const rows = new Map<string, DiaryRow & { seen: Set<string> }>()
  for (const e of log) {
    if (e.t < since) continue
    const group = ruleGroupOf(e.d?.g)
    if (!group) continue
    const row = rows.get(group.id) ?? { id: group.id, label: group.label, bad: 0, total: 0, share: 0, examples: [], link: weakLink(group), seen: new Set<string>() }
    row.total++
    if (!e.ok) {
      row.bad++
      const q = e.d?.q
      // журнал идёт от новых к старым: первые найденные примеры самые свежие
      if (q && row.examples.length < 3 && !row.seen.has(q)) {
        row.seen.add(q)
        row.examples.push({ q, ...(e.d?.a ? { a: e.d.a } : {}), ...(e.d?.y ? { y: e.d.y } : {}) })
      }
    }
    rows.set(group.id, row)
  }
  return [...rows.values()]
    .filter(r => r.bad > 0)
    .map(({ seen: _seen, ...r }) => ({ ...r, share: Math.round((r.bad / r.total) * 100) }))
    .sort((a, b) => b.bad - a.bad || b.share - a.share)
    .slice(0, limit)
}
