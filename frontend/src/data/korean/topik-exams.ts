/**
 * Настоящие варианты TOPIK I на сайте (`/korean/exam?tab=topik`): типы, статистика по вариантам и расчёт прогноза по результатам экзаменов.
 * Сами вопросы и ключ лежат на сервере (`backend/src/topik/exams.ts`); здесь только то, что нужно экрану. Тест: `topik-exams.spec.ts`.
 */
import { FORMAT, levelOf, type Range } from './topik'

export interface ExamInfo {
  id: string
  n: number
  title: string
  pointsEstimated: boolean
  audioSeconds: number
  counts: { listen: number; text: number; read: number }
}
export interface ExamOpen extends Omit<ExamInfo, 'counts'> {
  audio: string
  pages: { listen: string[]; text: string[]; read: string[] }
}
/** Попытка с сервера (ответы по проходам и результат по вопросам). */
export interface Attempt {
  id: string
  at: number
  exam: string
  la: number[]
  lt: number[]
  r: number[]
  sla: number
  slt: number
  sr: number
  ma: string
  mt: string
  mr: string
  seconds: number
}
/** Пробник, записанный вручную (баллы блоков), как в `topik_v1.mocks`. */
export interface ManualMock { at: number; l: number | null; r: number; src: 'site' | 'real'; n: number; v?: string }

/** Одна строка истории: и попытка на сайте, и записанная вручную. */
export interface Run {
  key: string
  at: number
  exam: string | null
  /** аудирование на слух, по тексту (только у попыток на сайте), чтение */
  l: number | null
  lt: number | null
  r: number
  seconds: number
  src: 'site' | 'manual'
}
export const runTotal = (r: Run): number => (r.l ?? 0) + r.r

export function toRuns(attempts: readonly Attempt[], mocks: readonly ManualMock[]): Run[] {
  const site: Run[] = attempts.map(a => ({ key: a.id, at: a.at, exam: a.exam, l: a.sla, lt: a.slt, r: a.sr, seconds: a.seconds, src: 'site' }))
  const manual: Run[] = mocks.filter(m => m.src === 'real').map(m => ({ key: `m${m.at}`, at: m.at, exam: m.v ?? null, l: m.l, lt: null, r: m.r, seconds: 0, src: 'manual' }))
  return [...site, ...manual].sort((a, b) => a.at - b.at)
}

export interface VariantStat {
  exam: string
  runs: number
  best: number | null
  last: number | null
  /** последняя попытка: слух, текст, чтение */
  lastL: number | null
  lastLt: number | null
  lastR: number | null
  /** на сколько баллов по тексту больше, чем на слух (последняя попытка с обоими проходами) */
  gap: number | null
  /** изменение итога от первой попытки к последней */
  delta: number | null
}

export function variantStats(runs: readonly Run[], exam: string): VariantStat {
  const mine = runs.filter(r => r.exam === exam)
  const totals = mine.filter(r => r.l !== null).map(runTotal)
  const last = mine.at(-1) ?? null
  const withText = [...mine].reverse().find(r => r.lt !== null && r.lt > 0 && r.l !== null)
  return {
    exam,
    runs: mine.length,
    best: totals.length ? Math.max(...totals) : null,
    last: last && last.l !== null ? runTotal(last) : null,
    lastL: last?.l ?? null,
    lastLt: last?.lt ?? null,
    lastR: last?.r ?? null,
    gap: withText ? withText.lt! - withText.l! : null,
    delta: totals.length > 1 ? totals.at(-1)! - totals[0]! : null,
  }
}

/** Самые трудные вопросы варианта: чаще всего неверно или пропущено (минимум две попытки). `part`: аудирование на слух / по тексту / чтение. */
export function hardest(attempts: readonly Attempt[], exam: string, part: 'a' | 't' | 'r', top = 8): { q: number; wrong: number; of: number }[] {
  const mine = attempts.filter(a => a.exam === exam)
  if (mine.length < 2) return []
  const field = part === 'a' ? 'ma' : part === 't' ? 'mt' : 'mr'
  const n = part === 'r' ? 40 : 30
  const out: { q: number; wrong: number; of: number }[] = []
  for (let i = 0; i < n; i++) {
    const asked = mine.filter(a => a[field][i] !== '-')
    if (asked.length < 2) continue
    const wrong = asked.filter(a => a[field][i] === '0').length
    if (wrong) out.push({ q: i + 1 + (part === 'r' ? 30 : 0), wrong, of: asked.length })
  }
  return out.sort((x, y) => y.wrong / y.of - x.wrong / x.of || y.wrong - x.wrong || x.q - y.q).slice(0, top)
}

/** Группы вопросов экзамена для подсказки «где теряю баллы» (номера по ключу 1–70). */
export const GROUPS: { id: string; label: string; from: number; to: number }[] = [
  { id: 'a1', label: 'Ответить на вопрос, где это (1–14)', from: 1, to: 14 },
  { id: 'a2', label: 'Диалоги и объявления (15–30)', from: 15, to: 30 },
  { id: 'r1', label: 'Слова, пропуски, афиши (31–42)', from: 31, to: 42 },
  { id: 'r2', label: 'Короткие тексты (43–56)', from: 43, to: 56 },
  { id: 'r3', label: 'Порядок и длинные тексты (57–70)', from: 57, to: 70 },
]
/** Доля верных по группе вопросов за все попытки варианта (по `ma` для 1–30 и `mr` для 31–70). */
export function groupShare(attempts: readonly Attempt[], g: (typeof GROUPS)[number]): number | null {
  let ok = 0
  let all = 0
  for (const a of attempts) {
    for (let q = g.from; q <= g.to; q++) {
      const c = q <= 30 ? a.ma[q - 1] : a.mr[q - 31]
      if (c === '-' || c === undefined) continue
      all++
      if (c === '1') ok++
    }
  }
  return all ? ok / all : null
}

/* ---------- прогноз по результатам экзаменов ---------- */

/** Сколько последних попыток берём и с какими весами (новая весомее). */
export const RECENT = [3, 2, 1] as const

export interface Evidence {
  n: number
  reading: Range
  listening: Range | null
}
const clamp = (v: number) => Math.min(100, Math.max(0, v))
function wmean(vals: number[]): { mid: number; sd: number } {
  const w = vals.map((_, i) => RECENT[i] ?? 1)
  const sum = w.reduce((a, b) => a + b, 0)
  const mid = vals.reduce((a, v, i) => a + v * w[i]!, 0) / sum
  const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, v, i) => a + w[i]! * (v - mid) ** 2, 0) / sum) : 0
  return { mid, sd }
}
const spread = (mid: number, sd: number, n: number): Range => {
  // одна попытка: ±10; чем больше попыток и ровнее результаты, тем уже (но не меньше ±4)
  const m = n <= 1 ? 10 : Math.max(4, Math.min(12, sd + 4))
  return { lo: clamp(mid - m), mid, hi: clamp(mid + m) }
}
/** Что говорят экзамены (настоящие варианты и записанные вручную пробники): чтение и аудирование на слух по последним попыткам; null, если попыток нет. */
export function fromRuns(runs: readonly Run[]): Evidence | null {
  const recent = [...runs].reverse().slice(0, RECENT.length)
  if (!recent.length) return null
  const r = wmean(recent.map(x => x.r))
  const lr = recent.filter(x => x.l !== null)
  const l = lr.length ? wmean(lr.map(x => x.l!)) : null
  return { n: runs.length, reading: spread(r.mid, r.sd, recent.length), listening: l ? spread(l.mid, l.sd, lr.length) : null }
}
/** Вес экзаменов против формулы по словам и грамматике: одна попытка 0,7, три и больше 0,9. */
export const examWeight = (n: number): number => Math.min(0.9, 0.5 + 0.2 * n)
export const mix = (formula: Range, exam: Range, w: number): Range => ({
  lo: formula.lo * (1 - w) + exam.lo * w,
  mid: formula.mid * (1 - w) + exam.mid * w,
  hi: formula.hi * (1 - w) + exam.hi * w,
})

export const levelName = (score: number): string => {
  const l = levelOf(score)
  return l === 0 ? `ниже 1-го уровня (нужно ${FORMAT.level1})` : `${l}-й уровень`
}
export const fmtDur = (s: number): string => (s >= 3600 ? `${Math.floor(s / 3600)} ч ${Math.round((s % 3600) / 60)} мин` : `${Math.max(1, Math.round(s / 60))} мин`)
