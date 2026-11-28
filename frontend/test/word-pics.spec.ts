import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import PicCards from '@/components/korean/PicCards.vue'
import { D } from '@/data/korean/words'
import { picUrl } from '@/data/korean/word-pics'

// Вкладка «Картинки»: все слова с картинкой, поиск, переворот карточки на слово.
const withPic = D.filter(w => picUrl(w.k))

describe('Картинки к словам', () => {
  it('показывает карточку на каждое слово с картинкой, ищет по слову и переводу, переворачивает', async () => {
    const w = await mountSuspended(PicCards)
    expect(w.findAll('.wp-card').length).toBe(withPic.length)
    expect(withPic.length).toBeGreaterThan(500)
    expect(w.find('.wp-card img').attributes('src')).toMatch(/^\/word-pics\/s\/w\d{3}(-b)?\.webp$/)

    const one = withPic[0]!
    await w.find('input[type="search"]').setValue(one.k)
    const cards = w.findAll('.wp-card')
    expect(cards.length).toBeGreaterThan(0)
    expect(cards.length).toBeLessThan(withPic.length)
    expect(cards[0]!.find('.wp-back b').text()).toContain(one.k.slice(0, 1))

    // нажатие переворачивает, повторное возвращает
    expect(cards[0]!.classes()).not.toContain('open')
    await cards[0]!.trigger('click')
    expect(w.findAll('.wp-card')[0]!.classes()).toContain('open')
    await w.findAll('.wp-card')[0]!.trigger('click')
    expect(w.findAll('.wp-card')[0]!.classes()).not.toContain('open')

    // пустой поиск возвращает все, «Показать все слова» открывает видимые
    await w.find('input[type="search"]').setValue('')
    expect(w.findAll('.wp-card').length).toBe(withPic.length)
    await w.find('.wp-all').trigger('click')
    expect(w.findAll('.wp-card.open').length).toBe(withPic.length)
  })
})
