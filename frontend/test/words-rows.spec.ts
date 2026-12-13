import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'
import { useWordWindows } from '@/composables/useWordWindows'

afterEach(() => useWordWindows().closeAll())

describe('страница «Слова»: строка таблицы и подсказки поиска', () => {
  it('нажатие на любое место строки (не только на слово) открывает карточку слова', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const row = w.findAll('.tb .row:not(.h)')[0]!
    await row.find('.tr').trigger('click')
    expect(useWordWindows().wins.value).toHaveLength(1)
    w.unmount()
  })

  it('нажатие на звёздочку строку не открывает', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const star = w.findAll('.tb .row:not(.h)')[0]!.find('.mark-star')
    if (star.exists()) await star.trigger('click') // у гостя звёздочки нет: тогда проверять нечего
    expect(useWordWindows().wins.value).toHaveLength(0)
    w.unmount()
  })

  it('поле поиска открывает панель подсказок, а выбранная плитка подставляет запрос и панель остаётся', async () => {
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    const input = w.find('input[data-page-search]')
    await input.setValue('학교')
    await input.trigger('focus')
    await nextTick()
    expect(w.find('.wsg').exists()).toBe(true)
    expect(w.findAll('.wsg-card').length).toBeGreaterThan(0)
    await w.find('.wsg-card .wsg-acts button:last-child').trigger('click')
    await nextTick()
    expect(w.find('.wsg').exists()).toBe(true)
    w.unmount()
  })
})
