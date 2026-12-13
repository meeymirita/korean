import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'
import FormsView from '@/views/korean/FormsView.vue'
import { CONJUGATIONS } from '@/data/korean/conjugation'

// владелец: «Формы глаголов» открываются на самой странице «Слова», без перехода на /korean/forms
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
})

const chip = (w: Awaited<ReturnType<typeof mountSuspended>>, name: string) => w.findAll('.chips .chip').find(c => c.text().includes(name))!

describe('«Формы глаголов» на странице «Слова»', () => {
  it('вкладка не ссылка, а кнопка: нажатие меняет содержимое, адрес остаётся', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    const forms = chip(w, 'Формы глаголов')
    expect(forms.element.tagName).toBe('BUTTON')
    expect(forms.attributes('href')).toBeUndefined()
    await forms.trigger('click')
    expect(w.find('.fm-tb').exists()).toBe(true)
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(CONJUGATIONS.length)
    expect(w.find('.tb:not(.fm-tb)').exists()).toBe(false)
    expect(useRoute().path).toBe('/korean/words')
    w.unmount()
  })

  it('выбор темы или «Все» возвращает таблицу слов', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    await flushPromises()
    await chip(w, 'Формы глаголов').trigger('click')
    await chip(w, 'Еда').trigger('click')
    expect(w.find('.fm-tb').exists()).toBe(false)
    expect(w.find('.tb .row:not(.h)').exists()).toBe(true)
    await chip(w, 'Формы глаголов').trigger('click')
    await chip(w, 'Все').trigger('click')
    expect(w.find('.fm-tb').exists()).toBe(false)
    w.unmount()
  })

  it('отдельная страница «Слово в разных формах» работает как прежде', async () => {
    const w = await mountSuspended(FormsView, { route: '/korean/forms' })
    expect(w.find('.fm-tb').exists()).toBe(true)
    expect(w.findAll('.fm-tb .row:not(.h)').length).toBe(CONJUGATIONS.length)
    w.unmount()
  })
})
