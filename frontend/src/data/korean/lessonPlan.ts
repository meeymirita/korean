/**
 * График уроков с Лерой по книгам 1A и 1B (блок под вкладкой «1A» на странице грамматики).
 * Порядок, который назвал владелец (2026-12-15): на уроке две грамматики (x-1 ①②, потом x-2 ③④), после двух уроков единицы идёт ещё один, «закрепление»
 * всего раздела. Уроки по субботам. Даты считаются от конца: закрепление 8-й единицы 1A выпало на 2026-12-26, до него по одной субботе на урок;
 * 1B идёт дальше по плану (по субботе на урок, без пропусков). Темы берутся из карточек (`bk` у `grammar.ts`), сам график ничего не хранит.
 */
export interface PlanCard {
  id: string
  ko: string
  /** номер в книге: ①, ②, ③, ④ */
  item: string
  ok: boolean
}

export interface PlanLesson {
  /** порядковый номер урока в книге */
  no: number
  book: '1A' | '1B'
  kind: 'pair' | 'review'
  unit: number
  /** раздел книги (`1-1`) для урока по грамматикам; пусто у закрепления */
  section: string
  cards: PlanCard[]
  /** ГГГГ-ММ-ДД, суббота */
  date: string
  /** урок ещё впереди (книга не пройдена или тема-заглушка) */
  planned: boolean
  /** чего не хватает до полного урока (нет карточки в данных) */
  note?: string
}

export interface PlanBook {
  book: '1A' | '1B'
  lessons: PlanLesson[]
}

export interface PlanGap {
  /** суббота без урока из `SKIPPED` или лишняя по счёту */
  date: string
  reason: string
}

export interface LessonPlan {
  books: PlanBook[]
  /** сколько суббот между стартом и первым уроком по счёту (должно быть 0; больше нуля: не сходится, где-то были отмены) */
  startGapWeeks: number
  /** субботы-пропуски, которые владелец назвал сам */
  gaps: PlanGap[]
}

/**
 * Пункты книги, у которых нет отдельной карточки: тему разобрали в другой карточке (проверено по `материалы/учебник/КАРТА.md`).
 * Ключ: раздел урока, значение: пояснение под уроком.
 */
export const MERGED: Record<string, string> = {
  '1-2': '③ вопрос с 이에요/예요? разобран в карточке 1-1 ②',
  '2-2': '③ «이 / 그 / 저 + слово» разобрано в карточке 2-1 ①',
}

/** Первая суббота занятий с Лерой */
export const PLAN_START = '2026-07-11'
/** Суббота закрепления последней единицы книги 1A (слова владельца 2026-12-15: 19.12 урок по 8-2 ③④, 26.12 закрепление) */
export const PLAN_LAST_1A = '2026-12-26'
/**
 * Субботы, когда урока не было (болезнь и другое), ГГГГ-ММ-ДД. Допиши ещё дату, если была другая отмена: график сам сдвинет остальные уроки.
 * 2026-09-05: владелец написал Лере, что не получится (слова владельца 2026-12-15).
 */
export const SKIPPED: string[] = ['2026-09-05']

const DAY = 86400000
const toMs = (d: string) => Date.parse(d + 'T00:00:00Z')
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const shiftDays = (d: string, n: number) => toIso(toMs(d) + n * DAY)

interface BkCard { id: string; ko: string; bk?: string; st: string; ahead?: boolean }

/** `6-2 ③` или `1B 9-1 ①` → книга, единица, раздел, номер */
function parseBk(bk: string): { book: '1A' | '1B'; unit: number; section: string; item: string } | null {
  const m = bk.match(/^(1B |2A )?(\d+)-(\d+)\s*(\S*)$/)
  if (!m || m[1] === '2A ') return null
  return { book: m[1] ? '1B' : '1A', unit: Number(m[2]), section: `${m[2]}-${m[3]}`, item: m[4] ?? '' }
}

/** Собирает график из карточек. Даты 1A считаются назад от `PLAN_LAST_1A` по субботам, пропуская `SKIPPED`; 1B идёт после. */
export function buildPlan(cards: BkCard[]): LessonPlan {
  const byBook: Record<'1A' | '1B', Map<number, Map<string, PlanCard[]>>> = { '1A': new Map(), '1B': new Map() }
  for (const g of cards) {
    const p = g.bk ? parseBk(g.bk) : null
    if (!p) continue
    const units = byBook[p.book]
    const sections = units.get(p.unit) ?? new Map<string, PlanCard[]>()
    sections.set(p.section, [...(sections.get(p.section) ?? []), { id: g.id, ko: g.ko, item: p.item, ok: g.st === 'ok' }])
    units.set(p.unit, sections)
  }

  const raw = (book: '1A' | '1B'): Omit<PlanLesson, 'date' | 'no'>[] => {
    const out: Omit<PlanLesson, 'date' | 'no'>[] = []
    for (const unit of [...byBook[book].keys()].sort((a, b) => a - b)) {
      const sections = byBook[book].get(unit)!
      const all: PlanCard[] = []
      for (const section of [...sections.keys()].sort()) {
        const cs = [...sections.get(section)!].sort((a, b) => a.item.localeCompare(b.item))
        all.push(...cs)
        out.push({ book, kind: 'pair', unit, section, cards: cs, planned: cs.some(c => !c.ok), note: cs.length < 2 ? (MERGED[section] ?? 'в данных одна карточка из двух') : undefined })
      }
      out.push({ book, kind: 'review', unit, section: '', cards: [], planned: all.some(c => !c.ok) })
    }
    return out
  }

  const skipped = new Set(SKIPPED)
  const saturdayBefore = (d: string) => { let x = shiftDays(d, -7); while (skipped.has(x)) x = shiftDays(x, -7); return x }
  const saturdayAfter = (d: string) => { let x = shiftDays(d, 7); while (skipped.has(x)) x = shiftDays(x, 7); return x }

  const a = raw('1A')
  const datesA: string[] = []
  let d = PLAN_LAST_1A
  for (let i = a.length - 1; i >= 0; i--) { datesA[i] = d; if (i > 0) d = saturdayBefore(d) }
  const lessonsA = a.map((l, i) => ({ ...l, no: i + 1, date: datesA[i]! }))

  const b = raw('1B')
  let next = PLAN_LAST_1A
  const lessonsB = b.map((l, i) => { next = saturdayAfter(next); return { ...l, no: i + 1, date: next } })

  const first = lessonsA[0]?.date ?? PLAN_START
  const startGapWeeks = Math.max(0, Math.round((toMs(first) - toMs(PLAN_START)) / (7 * DAY)))
  const gaps = SKIPPED.map(date => ({ date, reason: 'урока не было' })).sort((x, y) => x.date.localeCompare(y.date))
  return { books: [{ book: '1A', lessons: lessonsA }, { book: '1B', lessons: lessonsB }], startGapWeeks, gaps }
}

/** Субботы от `from` до `to` включительно (для проверок и подсказок) */
export function saturdaysBetween(from: string, to: string): string[] {
  const out: string[] = []
  for (let x = from; toMs(x) <= toMs(to); x = shiftDays(x, 7)) out.push(x)
  return out
}

/** «19.12» */
export function fmtShort(d: string): string {
  return `${d.slice(8, 10)}.${d.slice(5, 7)}`
}
