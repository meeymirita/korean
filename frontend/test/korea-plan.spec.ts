import { describe, expect, it } from 'vitest'
import { addMonths, ceilTo, firstSemester, forecastOf, forecastWithout, yearsToStart, fmtShort, liveProgress, paces, partTime, readParams, rubOf, type PlanDoc, type PlanUni } from '../src/lib/koreaPlan'

/** Цифры Kunsan и Kangwon сверены с расчётом из Excel «Корея 2029–2030» (публичные тарифы вузов 2026). */
const kunsan: PlanUni = { id: 'kunsan', name: 'Kunsan', tuition_per_semester: 2_955_000, admission_fee: 178_000, tariff_year: 2026, discount_topik4: { tuition_pct: 1, fixed: 0, fee_pct: 0 }, discount_topik3: { tuition_pct: 0, fixed: 500_000, fee_pct: 0 }, discount_semesters: 1 }
const kangwon: PlanUni = { id: 'kangwon', name: 'Kangwon (Вонджу)', tuition_per_semester: 2_729_000, admission_fee: 0, tariff_year: 2026, discount_topik4: { tuition_pct: 1, fixed: 0, fee_pct: 0 }, discount_topik3: { tuition_pct: 1, fixed: 0, fee_pct: 0 }, discount_semesters: 1 }
const gyeongsang: PlanUni = { id: 'gyeongsang', name: 'Gyeongsang', tuition_per_semester: 3_208_000, admission_fee: 180_000, tariff_year: 2026, discount_topik4: { tuition_pct: 1, fixed: 0, fee_pct: 0 }, discount_topik3: { tuition_pct: 1, fixed: 0, fee_pct: 0 }, discount_semesters: 2, conditional: true }
const doc = {
  params: {
    rate_plan: { value: 75 }, rate_cbr: { value: 62.7415 }, start_year: { value: 2030 }, growth_low: { value: 0.02 }, growth_base: { value: 0.04 }, growth_high: { value: 0.06 },
    round_step: { value: 50000 }, first_payment_limit: { value: 2000000 }, min_wage_2027: { value: 10700 }, work_hours_topik4: { value: 30 }, work_hours_no_topik4: { value: 15 },
    weeks_per_month: { value: 4.345 }, book_1a_done: { value: '2026-12' }, pace_now_months: { value: 5 }, pace_fast_months: { value: 4 }, pace_fastest_months: { value: 3 },
    grammar_per_week: { value: 2 }, months_4b_to_topik_result: { value: 3 },
  },
} as unknown as PlanDoc

describe('расчёты плана «Корея»', () => {
  it('первый семестр с TOPIK 4 и TOPIK 3', () => {
    expect(firstSemester(kunsan, 4)).toBe(178_000)
    expect(firstSemester(kunsan, 3)).toBe(2_633_000)
    expect(firstSemester(kangwon, 4)).toBe(0)
  })

  it('прогноз на 4 семестра при старте в 2030 совпадает с Excel', () => {
    const p = readParams(doc)
    expect(forecastOf(kunsan, p)).toEqual({ semester1: 250_000, semesters2_4: 10_950_000, total: 11_200_000, totalRub: 840_000, totalLow: 10_050_000, totalHigh: 12_350_000, withinLimit: true })
    expect(forecastOf(kangwon, p)).toMatchObject({ semester1: 0, semesters2_4: 10_100_000, total: 10_100_000, totalRub: 758_000, totalLow: 9_100_000, totalHigh: 11_200_000 })
  })

  it('год старта и рост платы пересчитывают прогноз', () => {
    const later = forecastOf(kunsan, readParams(doc, { startYear: 2031 }))
    expect(later.total).toBeGreaterThan(11_200_000)
    expect(forecastOf(kunsan, readParams(doc, { growthBase: 0 })).semesters2_4).toBe(ceilTo(2_955_000 * 3, 50_000))
  })

  it('скидка с условием: рядом считается итог без неё, у остальных вузов его нет', () => {
    const p = readParams(doc)
    expect(forecastOf(gyeongsang, p)).toMatchObject({ semester1: 250_000, semesters2_4: 8_000_000, total: 8_250_000, totalRub: 619_000 })
    expect(forecastWithout(gyeongsang, p)).toMatchObject({ semester1: 4_000_000, semesters2_4: 11_900_000, total: 15_900_000, totalRub: 1_193_000, withinLimit: false })
    expect(forecastWithout(kunsan, p)).toBeNull()
  })

  it('сколько лет с диплома до осени года старта', () => {
    expect(yearsToStart('2027-01', 2030)).toBeCloseTo(3.67, 2)
    expect(yearsToStart('2027-01', 2032)).toBeGreaterThan(5)
  })

  it('подработка: ставка × часы × недели', () => {
    expect(partTime(readParams(doc))).toEqual({ withTopik4: { krw: 1_394_745, rub: 104_606, hours: 30 }, without: { krw: 697_372, rub: 52_303, hours: 15 }, difference: { krw: 697_372, rub: 52_303 } })
    expect(rubOf(16_000_000, 75)).toBe(1_200_000)
  })

  it('темпы: книги, результат TOPIK 4 и ближайший набор', () => {
    const books = ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B'].map(book => ({ book }))
    const intakes = [{ intake: 'осень 2029', apply_from: '2029-03' }, { intake: 'весна 2030', apply_from: '2029-10' }, { intake: 'осень 2030', apply_from: '2030-03' }]
    const [now, fast, fastest] = paces(readParams(doc), books, intakes)
    expect(now).toMatchObject({ months: 5, book4b: '2029-11', topik4Result: '2030-02', intake: 'осень 2030', grammarPerWeek: 2 })
    expect(now!.done[1]).toBe('2027-05')
    expect(fast).toMatchObject({ book4b: '2029-04', topik4Result: '2029-07', intake: 'весна 2030', grammarPerWeek: 2.5 })
    expect(fastest!.intake).toBe('осень 2029')
  })

  it('живые числа: пройденные темы по разделам и очередь', () => {
    const live = liveProgress([{ s: 'Частицы', st: 'ok', bk: '1-1 ①' }, { s: 'Частицы', st: 'ok' }, { s: 'Время', st: 'ok', bk: '2-1 ①' }, { s: 'Время', st: 'soon', ahead: true, bk: '1B 1-1 ①' }, { s: 'Связки', st: 'soon', bk: '1-1 ②' }, { s: 'Связки', st: 'soon' }], ['Частицы', 'Время', 'Связки'], 1145)
    expect(live).toEqual({ books: [{ book: '1A', ok: 2, all: 3 }, { book: '1B', ok: 0, all: 1 }], share: 2 / 3 / 8, passed: 3, queue: 2, bySection: [{ section: 'Частицы', count: 2 }, { section: 'Время', count: 1 }], words: 1145 })
  })

  it('помощники: месяцы и короткие суммы', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2029-11', 3)).toBe('2030-02')
    expect(fmtShort(11_200_000)).toBe('₩11,2 млн')
    expect(fmtShort(250_000)).toBe('₩250 тыс.')
  })
})
