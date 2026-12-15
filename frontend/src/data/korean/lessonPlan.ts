/**
 * График уроков с Лерой по всем книгам 서울대 한국어+ от 1A до 4B (страница `/korean/book-plan`).
 * Порядок, который назвал владелец (2026-12-15): на уроке две грамматики (x-1 ①②, потом x-2 ③④), после двух уроков единицы идёт ещё один, «закрепление»
 * всего раздела. Уроки по субботам. Даты считаются от конца: закрепление 8-й единицы 1A выпало на 2026-12-26, до него по одной субботе на урок;
 * следующие книги идут дальше по плану (по субботе на урок, без пропусков и каникул). Темы 1A и 1B берутся из карточек (`bk` у `grammar.ts`), сам график ничего не хранит.
 * 2A: названия уроков с сайта издательства (`TITLES_2A`), числа единиц взяты из оглавления; 2B, 3A, 3B, 4A, 4B: оглавлений не нашли, число единиц и порядок
 * уроков взяты по аналогии с 1A, 1B и 2A (поле `est`), когда будут оглавления, поправь `BOOKS`.
 */
export type BookId = '1A' | '1B' | '2A' | '2B' | '3A' | '3B' | '4A' | '4B'

export interface BookInfo {
  id: BookId
  /** единицы по порядку: у 1A и 1B берутся из карточек, у остальных заданы здесь */
  units?: number[]
  /** есть ли оглавление: нет, значит расчёт по аналогии */
  est: boolean
}

/** Книги по порядку занятий. Нумерация единиц у 2B, 3B и 4B продолжает А-часть (10–18) по аналогии с 1A и 1B (9–16). */
export const BOOKS: BookInfo[] = [
  { id: '1A', est: false },
  { id: '1B', est: false },
  { id: '2A', units: [1, 2, 3, 4, 5, 6, 7, 8, 9], est: false },
  { id: '2B', units: [10, 11, 12, 13, 14, 15, 16, 17, 18], est: true },
  { id: '3A', units: [1, 2, 3, 4, 5, 6, 7, 8, 9], est: true },
  { id: '3B', units: [10, 11, 12, 13, 14, 15, 16, 17, 18], est: true },
  { id: '4A', units: [1, 2, 3, 4, 5, 6, 7, 8, 9], est: true },
  { id: '4B', units: [10, 11, 12, 13, 14, 15, 16, 17, 18], est: true },
]

/** Названия уроков книги 2A с сайта издательства (SNU Press, Kyobo), как написаны там */
export const TITLES_2A: Record<string, string> = {
  '1-1': '한국어를 배우려고 한국에 왔어요', '1-2': '제 고향은 춘천인데 닭갈비가 유명합니다',
  '2-1': '저는 요리하는 걸 좋아해요', '2-2': '매주 금요일이나 토요일에 모입니다',
  '3-1': '부산에 가 봤어요?', '3-2': '1박 2일 동안 전주에 갔다 왔어요',
  '4-1': '이거보다 더 긴 거 있어요?', '4-2': '지난주에 산 운동화를 교환하고 싶습니다',
  '5-1': '소포를 보내려고 왔는데요', '5-2': '비밀번호를 눌러 주세요',
  '6-1': '토요일마다 청소를 해요', '6-2': '수업이 끝난 후에 인사동에 갔어요',
  '7-1': '서울대학교까지 얼마나 걸릴까요?', '7-2': '영화관이 어디에 있는지 아세요?',
  '8-1': '축하 파티를 하기로 했어요', '8-2': '제가 먹을 것을 준비할게요',
  '9-1': '약을 먹는 게 어때요?', '9-2': '목이 부은 것 같아요',
}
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
  book: BookId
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
  /** название урока из оглавления книги (пока только 2A) */
  title?: string
  /** урок рассчитан по аналогии: оглавления книги нет */
  est: boolean
}

export interface PlanBook {
  book: BookId
  est: boolean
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
function parseBk(bk: string): { book: BookId; unit: number; section: string; item: string } | null {
  const m = bk.match(/^(1B |2A |2B |3A |3B |4A |4B )?(\d+)-(\d+)\s*(\S*)$/)
  if (!m) return null
  return { book: (m[1]?.trim() ?? '1A') as BookId, unit: Number(m[2]), section: `${m[2]}-${m[3]}`, item: m[4] ?? '' }
}

/** Собирает график из карточек и оглавлений. Даты 1A считаются назад от `PLAN_LAST_1A` по субботам, пропуская `SKIPPED`; следующие книги идут после по плану. */
export function buildPlan(cards: BkCard[]): LessonPlan {
  const byBook = new Map<BookId, Map<number, Map<string, PlanCard[]>>>()
  for (const b of BOOKS) byBook.set(b.id, new Map())
  for (const g of cards) {
    const p = g.bk ? parseBk(g.bk) : null
    if (!p) continue
    const units = byBook.get(p.book)!
    const sections = units.get(p.unit) ?? new Map<string, PlanCard[]>()
    sections.set(p.section, [...(sections.get(p.section) ?? []), { id: g.id, ko: g.ko, item: p.item, ok: g.st === 'ok' }])
    units.set(p.unit, sections)
  }

  const raw = (info: BookInfo): Omit<PlanLesson, 'date' | 'no'>[] => {
    const have = byBook.get(info.id)!
    const unitList = info.units ?? [...have.keys()].sort((a, b) => a - b)
    const out: Omit<PlanLesson, 'date' | 'no'>[] = []
    for (const unit of unitList) {
      const sections = have.get(unit) ?? new Map<string, PlanCard[]>()
      const all: PlanCard[] = []
      const names = info.units ? [`${unit}-1`, `${unit}-2`] : [...sections.keys()].sort()
      for (const section of names) {
        const found = sections.get(section) ?? []
        const cs = [...found].sort((a, b) => a.item.localeCompare(b.item))
        all.push(...cs)
        const noCards = cs.length === 0
        out.push({
          book: info.id, kind: 'pair', unit, section, cards: cs,
          planned: noCards || cs.some(c => !c.ok),
          note: !info.units && cs.length < 2 ? (MERGED[section] ?? 'в данных одна карточка из двух') : undefined,
          title: info.id === '2A' ? TITLES_2A[section] : undefined,
          est: info.est || noCards,
        })
      }
      out.push({ book: info.id, kind: 'review', unit, section: '', cards: [], planned: info.est || all.length === 0 || all.some(c => !c.ok), est: info.est })
    }
    return out
  }

  const skipped = new Set(SKIPPED)
  const saturdayBefore = (d: string) => { let x = shiftDays(d, -7); while (skipped.has(x)) x = shiftDays(x, -7); return x }
  const saturdayAfter = (d: string) => { let x = shiftDays(d, 7); while (skipped.has(x)) x = shiftDays(x, 7); return x }

  const books: PlanBook[] = []
  let lastDate = PLAN_LAST_1A
  for (const info of BOOKS) {
    const rows = raw(info)
    if (info.id === '1A') {
      const dates: string[] = []
      let d = PLAN_LAST_1A
      for (let i = rows.length - 1; i >= 0; i--) { dates[i] = d; if (i > 0) d = saturdayBefore(d) }
      books.push({ book: info.id, est: info.est, lessons: rows.map((l, i) => ({ ...l, no: i + 1, date: dates[i]! })) })
    } else {
      books.push({ book: info.id, est: info.est, lessons: rows.map((l, i) => { lastDate = saturdayAfter(lastDate); return { ...l, no: i + 1, date: lastDate } }) })
    }
  }

  const first = books[0]!.lessons[0]?.date ?? PLAN_START
  const startGapWeeks = Math.max(0, Math.round((toMs(first) - toMs(PLAN_START)) / (7 * DAY)))
  const gaps = SKIPPED.map(date => ({ date, reason: 'урока не было' })).sort((x, y) => x.date.localeCompare(y.date))
  return { books, startGapWeeks, gaps }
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
