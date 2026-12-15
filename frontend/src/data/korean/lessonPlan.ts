/**
 * График уроков с Лерой по всем книгам 서울대 한국어+ от 1A до 4B (страница `/korean/book-plan`).
 * Порядок, который назвал владелец (2026-12-15): на уроке две грамматики (x-1 ①②, потом x-2 ③④), после двух уроков единицы идёт ещё один, «закрепление»
 * всего раздела. Уроки по субботам. Даты считаются от конца: закрепление 8-й единицы 1A выпало на 2026-12-26, до него по одной субботе на урок;
 * следующие книги идут дальше по плану (по субботе на урок, без пропусков и каникул). Темы 1A и 1B берутся из карточек (`bk` у `grammar.ts`), сам график ничего не хранит.
 * 2A–4B: единицы и названия уроков из оглавлений издательства (`TOC`); грамматику по урокам издательство не пишет, поэтому «две грамматики на урок» принято
 * по аналогии с 1A и 1B (поле `est`). Лера оглавления пока не даёт (слова владельца 2026-12-15): когда даст темы, заменяй названия уроков на грамматики.
 */
export type BookId = '1A' | '1B' | '2A' | '2B' | '3A' | '3B' | '4A' | '4B'

/** Единица книги из оглавления: название единицы и названия её уроков (как на сайте издательства) */
export interface TocUnit {
  unit: number
  title: string
  lessons: string[]
}

export interface BookInfo {
  id: BookId
  /** оглавление (у 1A и 1B его нет: единицы и темы берутся из карточек) */
  toc?: TocUnit[]
  /** число грамматик на урок в книге неизвестно (издательство его не пишет), принято по аналогии с 1A и 1B: две на урок */
  est: boolean
}

/**
 * Оглавления 2A–4B: названия единиц и уроков с сайтов SNU Press и Kyobo (проверено 2026-12-15). Грамматику по урокам издательство не публикует:
 * она в книжке «문법 설명» внутри учебника. Поэтому в графике названия уроков настоящие, а «две грамматики на урок» (`est`) принято по аналогии с 1A и 1B.
 */
const TOC: Record<'2A' | '2B' | '3A' | '3B' | '4A' | '4B', TocUnit[]> = {
  '2A': [
    { unit: 1, title: '소개', lessons: ['한국어를 배우려고 한국에 왔어요', '제 고향은 춘천인데 닭갈비가 유명합니다'] },
    { unit: 2, title: '취미', lessons: ['저는 요리하는 걸 좋아해요', '매주 금요일이나 토요일에 모입니다'] },
    { unit: 3, title: '여행 경험', lessons: ['부산에 가 봤어요?', '1박 2일 동안 전주에 갔다 왔어요'] },
    { unit: 4, title: '쇼핑', lessons: ['이거보다 더 긴 거 있어요?', '지난주에 산 운동화를 교환하고 싶습니다'] },
    { unit: 5, title: '우체국과 은행', lessons: ['소포를 보내려고 왔는데요', '비밀번호를 눌러 주세요'] },
    { unit: 6, title: '하루 일과', lessons: ['토요일마다 청소를 해요', '수업이 끝난 후에 인사동에 갔어요'] },
    { unit: 7, title: '길 찾기', lessons: ['서울대학교까지 얼마나 걸릴까요?', '영화관이 어디에 있는지 아세요?'] },
    { unit: 8, title: '모임', lessons: ['축하 파티를 하기로 했어요', '제가 먹을 것을 준비할게요'] },
    { unit: 9, title: '건강한 생활', lessons: ['약을 먹는 게 어때요?', '목이 부은 것 같아요'] },
  ],
  '2B': [
    { unit: 10, title: '학교생활', lessons: ['우리 같이 시험공부를 하자', '기숙사를 신청하려면 어떻게 해야 하나요?'] },
    { unit: 11, title: '음식', lessons: ['난 순두부찌개 먹을래', '제가 먹어 본 냉면 중에서 제일 맛있었어요'] },
    { unit: 12, title: '외모와 성격', lessons: ['까만 스웨터를 입고 있어요', '제 친구는 바다처럼 마음이 넓습니다'] },
    { unit: 13, title: '감정', lessons: ['너무 속상하겠어요', '친구들과 친해지고 싶습니다'] },
    { unit: 14, title: '인생', lessons: ['대학교에 입학하게 됐어요', '고마운 사람을 만난 적이 있습니다'] },
    { unit: 15, title: '집', lessons: ['방이 넓어서 살기 좋아요', '벽에 가족사진이 걸려 있습니다'] },
    { unit: 16, title: '예절', lessons: ['반말을 해도 돼요?', '공연 중에 사진을 찍으면 안 됩니다'] },
    { unit: 17, title: '문화', lessons: ['콘서트를 보기 위해서 표를 사 놓았어요', '추석은 한국의 큰 명절 중 하나다'] },
    { unit: 18, title: '추억과 꿈', lessons: ['이번 학기가 끝나서 좋기는 하지만 아쉬워요', '한국에 온 지 벌써 6개월이나 됐다'] },
  ],
  '3A': [
    { unit: 1, title: '새로운 출발', lessons: ['시작과 만남', '학교생활'] },
    { unit: 2, title: '날씨와 여행', lessons: ['날씨 정보', '휴가 계획'] },
    { unit: 3, title: '인터넷 콘텐츠', lessons: ['재미있는 콘텐츠', '흥미로운 뉴스'] },
    { unit: 4, title: '약속과 만남', lessons: ['약속', '모임 장소'] },
    { unit: 5, title: '음식과 조리법', lessons: ['좋아하는 음식', '조리법'] },
    { unit: 6, title: '여가 생활', lessons: ['함께 하는 운동', '색다른 취미'] },
    { unit: 7, title: '소비와 절약', lessons: ['소비 성향', '중고 거래'] },
    { unit: 8, title: '한국 생활', lessons: ['문제와 해결', '문화 차이'] },
    { unit: 9, title: '사건과 사고', lessons: ['사고와 부상', '분실'] },
  ],
  '3B': [
    { unit: 10, title: '고장과 수리', lessons: ['고장 상황', '수리 요청'] },
    { unit: 11, title: '실수와 고민', lessons: ['실수와 후회', '고민과 조언'] },
    { unit: 12, title: '습관의 중요성', lessons: ['습관과 버릇', '계획과 실천'] },
    { unit: 13, title: '연애와 결혼', lessons: ['연애의 조건', '사랑 이야기'] },
    { unit: 14, title: '고향의 어제와 오늘', lessons: ['도시와 시골', '현재와 미래'] },
    { unit: 15, title: '건강한 몸과 마음', lessons: ['튼튼한 몸', '건강한 마음'] },
    { unit: 16, title: '일과 직업', lessons: ['아르바이트', '일하고 싶은 곳'] },
    { unit: 17, title: '특별한 날', lessons: ['기념일', '소중한 기억'] },
    { unit: 18, title: '연극', lessons: ['흥부와 놀부'] },
  ],
  '4A': [
    { unit: 1, title: '진로와 적성', lessons: ['진로', '능력과 자질'] },
    { unit: 2, title: '건강한 삶', lessons: ['질병과 증상', '건강한 습관'] },
    { unit: 3, title: '선택과 변화', lessons: ['만족과 후회', '사회 변화'] },
    { unit: 4, title: '기후와 문화', lessons: ['날씨와 기후', '기후와 문화의 특징'] },
    { unit: 5, title: '여행의 즐거움', lessons: ['아름다운 풍경', '여행의 기쁨'] },
    { unit: 6, title: '공연과 축제', lessons: ['함께 즐기는 축제', '감상과 평가'] },
    { unit: 7, title: '숫자로 보는 세상', lessons: ['조사 결과', '통계와 그래프'] },
    { unit: 8, title: '대중문화', lessons: ['스타와 대중문화', '대중문화의 영향'] },
    { unit: 9, title: '스포츠의 세계', lessons: ['흥미진진한 경기', '경기와 규칙'] },
  ],
  '4B': [
    { unit: 10, title: '태도와 평가', lessons: ['태도', '행동 평가'] },
    { unit: 11, title: '대인 관계', lessons: ['부탁과 거절', '사회생활'] },
    { unit: 12, title: '옛날이야기의 교훈', lessons: ['속담과 생활', '옛날이야기'] },
    { unit: 13, title: '논란거리', lessons: ['사회 문제', '의견과 비판'] },
    { unit: 14, title: '언어와 생활', lessons: ['다양한 언어 사용', '흥미로운 언어'] },
    { unit: 15, title: '소중한 환경', lessons: ['환경 문제와 원인', '환경 보호'] },
    { unit: 16, title: '동물과 식물', lessons: ['반려동물의 의미', '멸종과 보호'] },
    { unit: 17, title: '과학과 생활', lessons: ['일상생활 속 과학', '과학 지식의 활용'] },
    { unit: 18, title: '잊지 못할 인연', lessons: ['소중한 인연', '추억'] },
  ],
}

/** Книги по порядку занятий */
export const BOOKS: BookInfo[] = [
  { id: '1A', est: false },
  { id: '1B', est: false },
  { id: '2A', toc: TOC['2A'], est: true },
  { id: '2B', toc: TOC['2B'], est: true },
  { id: '3A', toc: TOC['3A'], est: true },
  { id: '3B', toc: TOC['3B'], est: true },
  { id: '4A', toc: TOC['4A'], est: true },
  { id: '4B', toc: TOC['4B'], est: true },
]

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
    const out: Omit<PlanLesson, 'date' | 'no'>[] = []
    const pushPair = (unit: number, section: string, title: string | undefined, found: PlanCard[], note?: string) => {
      const cs = [...found].sort((a, b) => a.item.localeCompare(b.item))
      out.push({ book: info.id, kind: 'pair', unit, section, cards: cs, planned: cs.length === 0 || cs.some(c => !c.ok), note, title, est: info.est && cs.length === 0 })
    }
    if (info.toc) {
      for (const u of info.toc) {
        const sections = have.get(u.unit) ?? new Map<string, PlanCard[]>()
        const all: PlanCard[] = []
        u.lessons.forEach((title, i) => {
          const section = `${u.unit}-${i + 1}`
          const found = sections.get(section) ?? []
          all.push(...found)
          pushPair(u.unit, section, title, found)
        })
        out.push({ book: info.id, kind: 'review', unit: u.unit, section: '', cards: [], planned: all.length === 0 || all.some(c => !c.ok), title: u.title, est: info.est && all.length === 0 })
      }
      return out
    }
    for (const unit of [...have.keys()].sort((a, b) => a - b)) {
      const sections = have.get(unit)!
      const all: PlanCard[] = []
      for (const section of [...sections.keys()].sort()) {
        const found = sections.get(section)!
        all.push(...found)
        pushPair(unit, section, undefined, found, found.length < 2 ? (MERGED[section] ?? 'в данных одна карточка из двух') : undefined)
      }
      out.push({ book: info.id, kind: 'review', unit, section: '', cards: [], planned: all.some(c => !c.ok), est: false })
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
