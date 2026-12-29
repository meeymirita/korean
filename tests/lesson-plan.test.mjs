import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const { G } = await load('/src/data/korean/grammar.ts')
const { buildPlan, saturdaysBetween, PLAN_START, PLAN_LAST_1A } = await load('/src/data/korean/lessonPlan.ts')
after(close)

const plan = buildPlan(G)
const [a, b] = plan.books

describe('график уроков с Лерой (data/korean/lessonPlan.ts)', () => {
  test('1A: на каждый раздел урок по двум грамматикам, после двух разделов единицы закрепление', () => {
    assert.equal(a.book, '1A')
    assert.equal(a.lessons.length, 24)
    const kinds = a.lessons.map(l => l.kind).join(',')
    assert.equal(kinds, Array(8).fill('pair,pair,review').join(','))
    for (const l of a.lessons.filter(x => x.kind === 'pair')) assert.ok(l.cards.length >= 1 && l.cards.length <= 2, l.section)
  })

  test('каждая карточка с номером из книги попадает ровно в один урок', () => {
    const ids = plan.books.flatMap(x => x.lessons.flatMap(l => l.cards.map(c => c.id)))
    assert.equal(new Set(ids).size, ids.length)
    const want = G.filter(g => g.bk).map(g => g.id)
    assert.deepEqual([...ids].sort(), [...want].sort())
  })

  test('даты: все субботы, по порядку, закрепление единицы 8 книги 1A выпало на 26.12.2026', () => {
    const all = [...a.lessons, ...b.lessons]
    for (const l of all) assert.equal(new Date(l.date + 'T00:00:00Z').getUTCDay(), 6, l.date)
    for (let i = 1; i < a.lessons.length; i++) assert.ok(a.lessons[i].date > a.lessons[i - 1].date)
    assert.equal(a.lessons.at(-1).date, PLAN_LAST_1A)
    assert.equal(a.lessons.at(-2).date, '2026-12-19')
    assert.ok(b.lessons[0].date > PLAN_LAST_1A)
  })

  test('сверка со стартом: суббот от 11.07 до 26.12 на одну больше, чем уроков, значит одна отмена не названа', () => {
    const slots = saturdaysBetween(PLAN_START, PLAN_LAST_1A).length
    assert.equal(slots, 25)
    assert.equal(plan.startGapWeeks, slots - a.lessons.length - plan.gaps.length)
  })

  test('все восемь книг до 4B подряд по субботам без дыр, у 2A–4B названия уроков из оглавления и пометка «по аналогии»', () => {
    assert.deepEqual(plan.books.map(x => x.book), ['1A', '1B', '2A', '2B', '3A', '3B', '4A', '4B'])
    assert.deepEqual(plan.books.map(x => x.lessons.length), [24, 24, 27, 27, 27, 26, 27, 27])
    const all = [a.lessons.at(-1).date, ...plan.books.slice(1).flatMap(x => x.lessons.map(l => l.date))]
    for (let i = 1; i < all.length; i++) assert.equal((Date.parse(all[i]) - Date.parse(all[i - 1])) / 86400000, 7, all[i])
    for (const x of plan.books.slice(2)) {
      assert.ok(x.est, x.book)
      assert.ok(x.lessons.every(l => l.title), `${x.book}: у каждого урока название из оглавления`)
    }
    assert.ok(plan.books.slice(3).every(x => x.lessons.every(l => l.est)))
    assert.equal(plan.books[5].lessons.filter(l => l.kind === 'pair').length, 17)
  })

  test('пройденное: у 1A все уроки пройдены, у 1B пройден только 9-1', () => {
    assert.ok(a.lessons.every(l => !l.planned))
    assert.deepEqual(b.lessons.filter(l => !l.planned).map(l => l.date), ['2027-01-02'])
    assert.equal(b.lessons.length, 24)
  })
})
