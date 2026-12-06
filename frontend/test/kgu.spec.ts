import { describe, expect, it } from 'vitest'
import { KGU_INTRO, KGU_UNITS, kguRange } from '@/data/korean/kgu'

// Учебник: границы страниц темы берутся из соседней темы; номера в оглавлении идут по возрастанию.
describe('оглавление учебника', () => {
  it('страницы тем растут по всей книге: введение, «Начнем с азов», 24 урока', () => {
    const all = [...KGU_INTRO, ...KGU_UNITS].flatMap(g => g.items.map(i => i.p))
    expect(KGU_UNITS).toHaveLength(24)
    expect(all.every((p, i) => i === 0 || p > all[i - 1]!)).toBe(true)
  })

  it('тема читается до страницы перед следующей; у последней нужна граница группы', () => {
    const azov = KGU_INTRO.find(g => g.id === 'azov')!
    expect(kguRange(azov.items, 2, azov.end)).toEqual({ from: 31, to: 36 })
    expect(kguRange(azov.items, 4, azov.end)).toEqual({ from: 39, to: 40 })
    expect(kguRange(azov.items, 4)).toBeNull()
  })
})
