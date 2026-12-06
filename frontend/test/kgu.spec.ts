import { describe, expect, it } from 'vitest'
import { KGU_INTRO, KGU_SPLIT, KGU_UNITS } from '@/data/korean/kgu'

// Учебник: номера страниц в оглавлении идут по возрастанию, ширина панели с книгой в разумных пределах.
describe('оглавление учебника', () => {
  it('страницы тем растут по всей книге: введение, «Начнем с азов», 24 урока', () => {
    const all = [...KGU_INTRO, ...KGU_UNITS].flatMap(g => g.items.map(i => i.p))
    expect(KGU_UNITS).toHaveLength(24)
    expect(all.every((p, i) => i === 0 || p > all[i - 1]!)).toBe(true)
  })

  it('ширина панели по умолчанию лежит между границами ручки', () => {
    expect(KGU_SPLIT.min).toBeLessThan(KGU_SPLIT.def)
    expect(KGU_SPLIT.def).toBeLessThan(KGU_SPLIT.max)
  })
})
