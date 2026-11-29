import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { load, close } from './_load.mjs'

after(close)
const { groupByMonthWeek, mondayOf, weekLabel } = await load('/src/lib/inboxGroups.ts')
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime()

describe('группировка «Входящих» по месяцам и неделям', () => {
  test('неделя начинается с понедельника, воскресенье относится к прошлой', () => {
    assert.equal(mondayOf(at(2026, 11, 29)).getDate(), 23)
    assert.equal(mondayOf(at(2026, 11, 30)).getDate(), 30)
    assert.equal(mondayOf(at(2026, 11, 23, 0)).getDate(), 23)
  })

  test('подпись недели: в пределах месяца и через границу месяцев', () => {
    assert.equal(weekLabel(new Date(2026, 10, 23)), '23–29 нояб.')
    assert.equal(weekLabel(new Date(2026, 10, 30)), '30 нояб. – 6 дек.')
  })

  test('месяцы, недели и записи идут от новых к старым', () => {
    const items = [
      { id: 'a', t: at(2026, 11, 21) },
      { id: 'b', t: at(2026, 11, 29) },
      { id: 'c', t: at(2026, 11, 24) },
      { id: 'd', t: at(2026, 10, 30) },
      { id: 'e', t: at(2026, 12, 1) },
    ]
    const g = groupByMonthWeek(items, x => x.t)
    assert.deepEqual(g.map(m => m.key), ['2026-12', '2026-11', '2026-10'])
    assert.equal(g[1].label, 'Ноябрь 2026')
    assert.deepEqual(g[1].weeks.map(w => w.label), ['23–29 нояб.', '16–22 нояб.'])
    assert.deepEqual(g[1].weeks[0].items.map(x => x.id), ['b', 'c'])
    assert.deepEqual(g[1].items.map(x => x.id), ['b', 'c', 'a'])
  })

  test('пустой список даёт пустой результат', () => {
    assert.deepEqual(groupByMonthWeek([], () => 0), [])
  })
})
