import { describe, expect, it } from 'vitest'
import { examWeight, fromRuns, groupShare, GROUPS, hardest, mix, runTotal, toRuns, variantStats, type Attempt, type ManualMock, type Run } from '@/data/korean/topik-exams'

const att = (o: Partial<Attempt> & { exam: string; at: number }): Attempt => ({ id: 'a' + o.at, la: [], lt: [], r: [], sla: 0, slt: 0, sr: 0, ma: '-'.repeat(30), mt: '-'.repeat(30), mr: '-'.repeat(40), seconds: 600, ...o })
const run = (o: Partial<Run>): Run => ({ key: 'k' + (o.at ?? 0), at: 0, exam: '52', l: 40, lt: null, r: 40, seconds: 0, src: 'site', ...o })

describe('TOPIK I: настоящие варианты, статистика и прогноз', () => {
  it('история объединяет попытки на сайте и пробники вручную по времени', () => {
    const mocks: ManualMock[] = [{ at: 5, l: 20, r: 30, src: 'real', n: 0, v: '60' }, { at: 1, l: null, r: 50, src: 'site', n: 40 }]
    const runs = toRuns([att({ exam: '52', at: 3, sla: 50, slt: 70, sr: 60 })], mocks)
    expect(runs.map(r => r.at)).toEqual([3, 5])
    expect(runs[1]).toMatchObject({ exam: '60', l: 20, r: 30, src: 'manual', lt: null })
    expect(runTotal(runs[0]!)).toBe(110)
  })
  it('статистика варианта: лучший, последний, рост, разница «текст − слух»', () => {
    const runs = [run({ at: 1, l: 30, lt: 50, r: 30 }), run({ at: 2, l: 45, lt: 70, r: 50 }), run({ at: 3, exam: '60', l: 90, r: 90 })]
    const s = variantStats(runs, '52')
    expect(s).toMatchObject({ runs: 2, best: 95, last: 95, delta: 35, gap: 25, lastL: 45, lastLt: 70, lastR: 50 })
    expect(variantStats(runs, '91')).toMatchObject({ runs: 0, best: null, last: null, gap: null, delta: null })
  })
  it('трудные вопросы нужны минимум две попытки и считаются по доле промахов', () => {
    const m1 = '0' + '1'.repeat(29)
    const m2 = '0' + '1'.repeat(28) + '0'
    expect(hardest([att({ exam: '52', at: 1, ma: m1 })], '52', 'a')).toEqual([])
    const h = hardest([att({ exam: '52', at: 1, ma: m1 }), att({ exam: '52', at: 2, ma: m2 })], '52', 'a')
    expect(h[0]).toEqual({ q: 1, wrong: 2, of: 2 })
    expect(h[1]).toEqual({ q: 30, wrong: 1, of: 2 })
  })
  it('пропущенные вопросы не считаются промахом по группе', () => {
    const a = att({ exam: '52', at: 1, ma: '1'.repeat(7) + '-'.repeat(7) + '0'.repeat(16) })
    expect(groupShare([a], GROUPS[0]!)).toBe(1)
    expect(groupShare([a], GROUPS[1]!)).toBe(0)
    expect(groupShare([a], GROUPS[3]!)).toBeNull()
  })
  it('прогноз по экзаменам: новая попытка весомее, разброс сужается', () => {
    expect(fromRuns([])).toBeNull()
    const one = fromRuns([run({ at: 1, l: 30, r: 40 })])!
    expect(one.reading.mid).toBe(40)
    expect(one.reading.hi - one.reading.mid).toBe(10)
    const many = fromRuns([run({ at: 1, l: 10, r: 10 }), run({ at: 2, l: 40, r: 40 }), run({ at: 3, l: 70, r: 70 })])!
    // веса 3, 2, 1 от новой к старой: (70·3 + 40·2 + 10·1) / 6 = 50
    expect(many.reading.mid).toBeCloseTo(50, 5)
    expect(many.listening!.mid).toBeCloseTo(50, 5)
    expect(many.reading.hi - many.reading.mid).toBeLessThanOrEqual(12)
    expect(many.reading.hi - many.reading.mid).toBeGreaterThanOrEqual(4)
  })
  it('без аудирования в записях слух не придумывается', () => {
    const e = fromRuns([run({ at: 1, l: null, r: 55 })])!
    expect(e.listening).toBeNull()
    expect(e.reading.mid).toBe(55)
  })
  it('вес экзаменов растёт от 0,7 до 0,9 и смешивается с формулой', () => {
    expect(examWeight(1)).toBeCloseTo(0.7)
    expect(examWeight(2)).toBeCloseTo(0.9)
    expect(examWeight(9)).toBe(0.9)
    expect(mix({ lo: 0, mid: 100, hi: 100 }, { lo: 50, mid: 50, hi: 50 }, 0.5)).toEqual({ lo: 25, mid: 75, hi: 75 })
  })
})
