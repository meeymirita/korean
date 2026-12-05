import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'
import { useWordWindows } from '@/composables/useWordWindows'

describe('страница «Слова»: лист «Корневые слоги»', () => {
  it('кнопка рядом с «Закрепление по темам» открывает лист со словами из словаря; слово открывает окно; печатная копия только на время печати', async () => {
    sessionStorage.removeItem('words_syl')
    const w = await mountSuspended(WordsView, { route: '/korean/words' })
    expect(w.find('.rsyl').exists()).toBe(false)
    const btn = w.find('.wd-syl-btn')
    expect(btn.text()).toContain('Корневые слоги')
    await btn.trigger('click')
    expect(w.find('.rsyl').exists()).toBe(true)
    expect(w.findAll('.rsyl-table tbody tr').length).toBeGreaterThan(20)
    expect(w.findAll('.rsyl-w.ext').length).toBeGreaterThan(0)

    // слово из словаря: нажатие открывает окно слова
    await w.find('.rsyl-w.btn').trigger('click')
    expect(document.body.querySelectorAll('.ww-win')).toHaveLength(1)
    useWordWindows().closeAll()
    await nextTick()

    // печатной копии нет, пока не нажали «Печать / PDF»
    expect(document.body.querySelector('.rsyl-print')).toBeNull()
    await w.find('.api-actions .nw-add').trigger('click')
    expect(w.find('.rsyl').exists()).toBe(false)
    w.unmount()
  })
})
