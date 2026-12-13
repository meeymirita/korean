/**
 * «План: Корея» (`/korean/plan-korea`): расчёты по присланному JSON (`docs/korea-plan.md`).
 * Формулы те же, что были на листах Excel «Прогноз», «Виза и деньги», «Прогресс»: сервер хранит только вводные и вузы, всё остальное считается здесь,
 * поэтому при смене года старта, курса, роста платы или темпа страница пересчитывается сама.
 */

export interface Discount { tuition_pct: number; fixed: number; fee_pct: number }
/** Проверка условия скидки по моему положению: true выполняется, false нет, null решаешь ты или неизвестно. */
export interface PlanCheck { ok: boolean | null; text: string }
export interface PlanProfile {
  education?: { level: string; years?: number; field?: string; diploma?: string; note?: string }[]
  achievements?: string
  notes?: string[]
}
export interface PlanUni {
  id: string
  name: string
  city?: string
  type?: string
  programs?: string
  tuition_per_semester: number
  admission_fee?: number
  tariff_year?: number
  discount_topik4?: Discount
  discount_topik3?: Discount
  discount_semesters?: number
  conditions?: string
  language?: string
  after_first_semester?: string
  visa?: { amount?: string; alternatives?: string; discount_without_topik4?: boolean }
  guide?: string
  source_url?: string
  note?: string | null
  /** скидка держится на условиях сверх приёма (стипендия по отбору, рекомендация, без работы): рядом считается итог без неё */
  conditional?: boolean
  my_check?: PlanCheck[]
}
export interface PlanParam { label?: string; value: number | string; source?: string }
export interface PlanBook { book: string; level?: number; topik_after?: string | null }
export interface PlanIntake { intake: string; apply_from: string }
export interface PlanDoc {
  meta: { title: string; checked?: string; note?: string }
  profile?: PlanProfile
  params: Record<string, PlanParam>
  findings?: string[]
  universities: PlanUni[]
  visa?: { note?: string }
  dormitories?: { name: string; from: number; to: number; includes?: string }[]
  gks?: {
    items?: { label: string; value: string | number; comment?: string }[]
    stipend_month_krw?: number
    language_points?: { level: string; share: number; comment?: string | null }[]
    notes?: string[]
  }
  progress?: {
    as_of?: string
    now?: { books_done?: number; books_total?: number }
    vocabulary_history?: { date: string; words: number }[]
    vocabulary_targets?: { label: string; words: number }[]
    books?: PlanBook[]
    intakes?: PlanIntake[]
    assumption?: string
  }
  plan?: { period: string; korean?: string; admission_money?: string; priority?: string; status?: string; notes?: string }[]
  check_more?: { name: string; known?: string; missing?: string; url?: string }[]
  questions?: { to?: string; question: string; why?: string }[]
  sources?: { title: string; url: string }[]
}

/** Вводные, которые можно менять на странице (остальное берётся из JSON). */
export interface PlanOverrides { startYear?: number; ratePlan?: number; growthBase?: number; paceNow?: number; rateCbr?: number }

export interface PlanParams {
  ratePlan: number
  rateCbr: number
  startYear: number
  growthLow: number
  growthBase: number
  growthHigh: number
  roundStep: number
  firstLimit: number
  visaAmount: number
  minWage: number
  hoursTopik4: number
  hoursNoTopik4: number
  weeksPerMonth: number
  book1aDone: string
  paceNow: number
  paceFast: number
  paceFastest: number
  grammarPerWeek: number
  monthsToResult: number
}

const val = (p: PlanDoc['params'], k: string, def: number): number => {
  const v = Number(p[k]?.value)
  return Number.isFinite(v) ? v : def
}

export function readParams(doc: Pick<PlanDoc, 'params'>, o: PlanOverrides = {}): PlanParams {
  const p = doc.params
  return {
    ratePlan: o.ratePlan ?? val(p, 'rate_plan', 75),
    rateCbr: o.rateCbr ?? val(p, 'rate_cbr', 62.7415),
    startYear: o.startYear ?? val(p, 'start_year', 2030),
    growthLow: val(p, 'growth_low', 0.02),
    growthBase: o.growthBase ?? val(p, 'growth_base', 0.04),
    growthHigh: val(p, 'growth_high', 0.06),
    roundStep: val(p, 'round_step', 50000),
    firstLimit: val(p, 'first_payment_limit', 2_000_000),
    visaAmount: val(p, 'visa_amount', 16_000_000),
    minWage: val(p, 'min_wage_2027', 10700),
    hoursTopik4: val(p, 'work_hours_topik4', 30),
    hoursNoTopik4: val(p, 'work_hours_no_topik4', 15),
    weeksPerMonth: val(p, 'weeks_per_month', 4.345),
    book1aDone: String(p.book_1a_done?.value ?? '2026-12'),
    paceNow: o.paceNow ?? val(p, 'pace_now_months', 5),
    paceFast: val(p, 'pace_fast_months', 4),
    paceFastest: val(p, 'pace_fastest_months', 3),
    grammarPerWeek: val(p, 'grammar_per_week', 2),
    monthsToResult: val(p, 'months_4b_to_topik_result', 3),
  }
}

/** Как CEILING в Excel; поправка на дробные хвосты. */
export const ceilTo = (x: number, step: number): number => Math.max(0, Math.ceil(x / step - 1e-9)) * step

/** Платёж 1-го семестра по тарифу (со скидкой), как в Excel: плата × (1 − скидка) − фикс + взнос × (1 − скидка на взнос). */
export function firstSemester(u: PlanUni, topik: 3 | 4): number {
  const d = (topik === 4 ? u.discount_topik4 : u.discount_topik3) ?? { tuition_pct: 0, fixed: 0, fee_pct: 0 }
  return Math.max(0, Math.round(u.tuition_per_semester * (1 - d.tuition_pct) - d.fixed + (u.admission_fee ?? 0) * (1 - d.fee_pct)))
}

export interface Forecast {
  semester1: number
  semesters2_4: number
  total: number
  totalRub: number
  totalLow: number
  totalHigh: number
  withinLimit: boolean
}

/** Все 4 семестра при старте осенью `startYear`: рост платы в год, округление вверх (лист «Прогноз»). */
export function forecastOf(u: PlanUni, p: PlanParams): Forecast {
  const c = u.tuition_per_semester
  const d = firstSemester(u, 4)
  const ty = u.tariff_year ?? 2026
  const e = u.discount_semesters ?? 1
  const f = u.discount_topik4?.tuition_pct ?? 0
  const y = (g: number, add: number) => (1 + g) ** (p.startYear + add - ty)
  const second = (g: number) => (e >= 2 ? c * f * y(g, 1) : 0)
  const semester1 = ceilTo(d * y(p.growthBase, 0), p.roundStep)
  const semesters2_4 = ceilTo(c * (2 * y(p.growthBase, 1) + y(p.growthBase, 2)) - second(p.growthBase), p.roundStep)
  const whole = (g: number) => ceilTo(d * y(g, 0) + c * (2 * y(g, 1) + y(g, 2)) - second(g), p.roundStep)
  const total = semester1 + semesters2_4
  return { semester1, semesters2_4, total, totalRub: ceilTo((total * p.ratePlan) / 1000, 1000), totalLow: whole(p.growthLow), totalHigh: whole(p.growthHigh), withinLimit: semester1 <= p.firstLimit }
}

/** Итог на 4 семестра, если скидка с условием не достанется (полный тариф); только у вузов с `conditional`. */
export function forecastWithout(u: PlanUni, p: PlanParams): Forecast | null {
  if (!u.conditional) return null
  return forecastOf({ ...u, discount_topik4: undefined, discount_topik3: undefined, discount_semesters: 1 }, p)
}

/** Сколько лет пройдёт от диплома `ГГГГ-ММ` до осени года старта (сентябрь). */
export function yearsToStart(diploma: string, startYear: number): number {
  const [y, m] = diploma.split('-').map(Number) as [number, number]
  return startYear + 8 / 12 - (y + (m - 1) / 12)
}

export const rubOf = (krw: number, rate: number): number => ceilTo((krw * rate) / 1000, 1000)

/** Подработка в месяц: ставка × часы × недель в месяце; без TOPIK 4 вдвое меньше часов. */
export function partTime(p: PlanParams) {
  const k4 = p.minWage * p.hoursTopik4 * p.weeksPerMonth
  const k0 = p.minWage * p.hoursNoTopik4 * p.weeksPerMonth
  const r = (k: number) => Math.round((k * p.ratePlan) / 1000)
  return {
    withTopik4: { krw: Math.floor(k4 + 1e-6), rub: r(k4), hours: p.hoursTopik4 },
    without: { krw: Math.floor(k0 + 1e-6), rub: r(k0), hours: p.hoursNoTopik4 },
    difference: { krw: Math.floor(k4 - k0 + 1e-6), rub: r(k4 - k0) },
  }
}

/** «2026-12» + n месяцев. */
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
export const monthLabel = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number) as [number, number]
  return `${MONTHS[m - 1]} ${y}`
}

export interface Pace {
  id: 'now' | 'fast' | 'fastest'
  name: string
  months: number
  grammarPerWeek: number
  /** по каждой книге: когда закончится */
  done: string[]
  book4b: string
  topik4Result: string
  intake: string | null
}

/** Три темпа: сколько месяцев на книгу → когда закончится каждая книга, когда будет результат TOPIK 4 и какой набор ближайший. */
export function paces(p: PlanParams, books: PlanBook[], intakes: PlanIntake[]): Pace[] {
  const rows: [Pace['id'], string, number][] = [['now', 'Сейчас', p.paceNow], ['fast', 'Ускоренный', p.paceFast], ['fastest', 'Быстрый', p.paceFastest]]
  return rows.map(([id, name, months]) => {
    const done = books.map((_, i) => addMonths(p.book1aDone, i * months))
    const book4b = done[done.length - 1] ?? p.book1aDone
    const topik4Result = addMonths(book4b, p.monthsToResult)
    const intake = intakes.find(i => i.apply_from >= topik4Result)?.intake ?? null
    return { id, name, months, grammarPerWeek: Math.round(((p.grammarPerWeek * p.paceNow) / months) * 100) / 100, done, book4b, topik4Result, intake }
  })
}

/** Живые числа из данных сайта (карточки грамматики и словарь), не из JSON. */
export interface LiveCard { s: string; st: string; bk?: string; ahead?: boolean }
export function liveProgress(cards: LiveCard[], sections: readonly string[], words: number, totalBooks = 8) {
  const passed = cards.filter(c => c.st === 'ok')
  /** Книги, которые есть на сайте: карточки с `bk` без префикса «1B» это книга 1A, с префиксом 1B. Остальные книги (2A–4B) на сайте ещё не заведены. */
  const books = (['1A', '1B'] as const).map(book => {
    const own = cards.filter(c => c.bk && (c.bk.startsWith('1B') ? '1B' : '1A') === book)
    return { book, ok: own.filter(c => c.st === 'ok').length, all: own.length }
  })
  const share = totalBooks ? books.reduce((a, b) => a + (b.all ? b.ok / b.all : 0), 0) / totalBooks : 0
  return {
    books,
    share,
    passed: passed.length,
    queue: cards.filter(c => c.st !== 'ok' && (c.ahead || c.bk)).length,
    bySection: sections.map(s => ({ section: s, count: passed.filter(c => c.s === s).length })).filter(r => r.count > 0),
    words,
  }
}

export const fmtNum = (n: number): string => Math.round(n).toLocaleString('ru-RU').replace(/ | /g, ' ')
export const fmtKrw = (n: number): string => `₩${fmtNum(n)}`
export const fmtRub = (n: number): string => `${fmtNum(n)} ₽`
/** «₩11,2 млн» для крупных сумм, «₩250 тыс.» для мелких. */
export function fmtShort(n: number): string {
  if (n >= 1_000_000) return `₩${(n / 1_000_000).toFixed(1).replace('.', ',').replace(/,0$/, '')} млн`
  if (n >= 1000) return `₩${Math.round(n / 1000)} тыс.`
  return `₩${n}`
}
