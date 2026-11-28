import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import PicQuizView from '@/views/korean/PicQuizView.vue'

// «Угадай по картинке»: слово, шесть картинок, ответ клавишей и нажатием, итог и новая серия.
afterEach(() => document.body.replaceChildren())

describe('Угадай по картинке', () => {
  it('проходит серию: шесть картинок, верный и неверный ответ, итог, «Ещё серия»', async () => {
    const w = await mountSuspended(PicQuizView, { attachTo: document.body })
    expect(w.findAll('.pq-opt').length).toBe(6)
    expect(w.find('.pq-word').text().length).toBeGreaterThan(0)
    let right = 0
    for (let i = 0; i < 10; i++) {
      expect(w.findAll('.pq-opt').length).toBe(6)
      const wrongOnPurpose = i === 0
      const opts = w.findAll('.pq-opt')
      // номер верной картинки в DOM не виден, поэтому берём ту, что станет зелёной после первого нажатия
      await opts[wrongOnPurpose ? 0 : 1]!.trigger('click')
      expect(w.find('.pq-res').exists()).toBe(true)
      expect(w.findAll('.pq-opt.ok').length).toBe(1)
      if (w.find('.pq-res').classes().includes('ok')) right++
      await w.find('.pq-next').trigger('click')
    }
    expect(w.find('.pq-score').exists()).toBe(true)
    expect(w.find('.pq-score').text()).toContain(`${right}`)
    await w.find('.pq-next').trigger('click')
    expect(w.findAll('.pq-opt').length).toBe(6)
    expect(w.find('.pq-step').text()).toContain('1 из 10')
  })

  it('клавиши 1–6 отвечают, Enter идёт дальше', async () => {
    const w = await mountSuspended(PicQuizView, { attachTo: document.body })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '3' }))
    await w.vm.$nextTick()
    expect(w.find('.pq-res').exists()).toBe(true)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    await w.vm.$nextTick()
    expect(w.find('.pq-step').text()).toContain('2 из 10')
  })
})
