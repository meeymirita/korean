import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import MistakesView from '@/views/korean/MistakesView.vue'
import { G } from '@/data/korean/grammar'
import { useProgressStore } from '@/stores/progress'

// «Мои ошибки»: блок «По темам за 30 дней».
const card = G.find(g => g.st === 'ok')!

describe('«Мои ошибки»: дневник по темам', () => {
  it('без ошибок по темам блока нет', async () => {
    useProgressStore().data.log = []
    const w = await mountSuspended(MistakesView)
    expect(w.find('.mk-diary').exists()).toBe(false)
  })

  it('показывает правило с числом ошибок, примером и ссылкой «Потренировать»', async () => {
    useProgressStore().data.log = [
      { t: Date.now() - 1000, w: null, ok: false, s: 'game', d: { g: card.id, q: 'Пример вопроса', a: 'верно', y: 'не то' } },
      { t: Date.now() - 2000, w: null, ok: true, s: 'game', d: { g: card.id, q: 'Другой' } },
    ]
    const w = await mountSuspended(MistakesView)
    const topic = w.find('.mk-topic')
    expect(topic.exists()).toBe(true)
    expect(topic.text()).toContain(card.ru)
    expect(topic.text()).toContain('1 ошибок из 2')
    expect(topic.text()).toContain('Пример вопроса')
    expect(topic.find('a.mk-go').attributes('href')).toContain(`g=${card.id}`)
  })
})
