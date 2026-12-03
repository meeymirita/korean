import { describe, expect, it } from 'vitest'
import { mergeByRu, pickRandom } from '../src/translation-sets/random.js'

const row = (id: string, g: string, l: number) => ({ id, ru: id, g, l })

describe('случайный набор перевода', () => {
  const rows = [
    ...Array.from({ length: 500 }, (_, i) => row(`a1-${i}`, 'a', 1)),
    ...Array.from({ length: 3 }, (_, i) => row(`a4-${i}`, 'a', 4)),
    ...Array.from({ length: 4 }, (_, i) => row(`b2-${i}`, 'b', 2)),
  ]

  it('берёт нужное число без повторов, а если мало предложений, то все', () => {
    const got = pickRandom(rows, 15)
    expect(got).toHaveLength(15)
    expect(new Set(got.map(r => r.id)).size).toBe(15)
    expect(pickRandom(rows.slice(-7), 15)).toHaveLength(7)
    expect(pickRandom([], 15)).toEqual([])
  })

  it('разные грамматики и уровни выпадают наравне, а не по числу предложений', () => {
    let long = 0
    let b = 0
    for (let i = 0; i < 200; i++) {
      const got = pickRandom(rows, 6)
      if (got.some(r => r.l === 4)) long++
      if (got.some(r => r.g === 'b')) b++
    }
    expect(long).toBeGreaterThan(150)
    expect(b).toBeGreaterThan(150)
  })
})

describe('одно русское предложение в пуле', () => {
  const a = { ru: 'Кимчи вкусное.', ko: '김치가 맛있어요.' }
  const b = { ru: 'кимчи вкусное', ko: '김치는 맛있어요.' }
  const c = { ru: 'Кофе вкусный.', ko: '커피가 맛있어요.' }

  it('склеивает одинаковый русский текст, другие корейские варианты кладёт в alt', () => {
    const got = mergeByRu([a, b, c, b])
    expect(got).toHaveLength(2)
    expect(got[0]).toMatchObject({ ko: a.ko, alt: [b.ko] })
    expect(got[1]!.alt).toBeUndefined()
  })

  it('не меняет исходные строки (пул кэшируется)', () => {
    mergeByRu([a, b])
    expect('alt' in a).toBe(false)
  })
})
