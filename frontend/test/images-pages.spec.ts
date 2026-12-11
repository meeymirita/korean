import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import GrammarView from '@/views/korean/GrammarView.vue'
import WordsView from '@/views/korean/WordsView.vue'

// библиотека картинок живёт на «Словах» и «Грамматике» (кнопка «Картинки», только владелец), а не во вкладке кабинета
let owner = true
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => owner, isGuest: () => !owner, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  owner = true
})

describe('картинки на «Грамматике» и «Словах»', () => {
  it('«Грамматика»: кнопка «Картинки» открывает библиотеку вместо карточек и возвращает назад', async () => {
    const w = await mountSuspended(GrammarView)
    await flushPromises()
    const btn = w.find('.gparts-pics')
    expect(btn.exists()).toBe(true)
    expect(w.find('.gparts-lib').exists()).toBe(false)
    await btn.trigger('click')
    await flushPromises()
    expect(w.find('.gparts-lib').exists()).toBe(true)
    expect(w.find('.gg').exists()).toBe(false)
    await w.find('.gparts-pics').trigger('click')
    await flushPromises()
    expect(w.find('.gparts-lib').exists()).toBe(false)
    expect(w.find('.gg').exists()).toBe(true)
  })

  it('«Грамматика»: гостю кнопки «Картинки» нет', async () => {
    owner = false
    const w = await mountSuspended(GrammarView)
    await flushPromises()
    expect(w.find('.gparts-pics').exists()).toBe(false)
  })

  it('«Слова»: кнопка «Картинки» в ряду тем, ?view=images открывает библиотеку сразу', async () => {
    const w = await mountSuspended(WordsView)
    await flushPromises()
    expect(w.findAll('.wd-topics-toggle').some(b => b.text().includes('Картинки'))).toBe(true)
    await w.findAll('.wd-topics-toggle').find(b => b.text().includes('Картинки'))!.trigger('click')
    await flushPromises()
    expect(w.find('section.api-page[aria-label="Картинки"]').exists()).toBe(true)
    const direct = await mountSuspended(WordsView, { route: '/korean/words?view=images' })
    await flushPromises()
    expect(direct.find('section.api-page[aria-label="Картинки"]').exists()).toBe(true)
  })

  it('«Слова»: гостю кнопки «Картинки» нет', async () => {
    owner = false
    const w = await mountSuspended(WordsView)
    await flushPromises()
    expect(w.findAll('.wd-topics-toggle').some(b => b.text().includes('Картинки'))).toBe(false)
  })
})
