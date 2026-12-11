import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ImageRow from '@/components/cabinet/ImageRow.vue'
import { useImagesStore, type ImageItem } from '@/stores/images'

// строка вида «Список» в библиотеке картинок: поля и теги правятся на месте и сохраняются сами
const item = (over: Partial<ImageItem> = {}): ImageItem => ({ id: 'a', name: 'a.png', caption: '', description: '', tags: [], mime: 'image/png', size: 1000, width: 800, height: 400, created: 1, ...over })

function setup(it: ImageItem) {
  const store = useImagesStore()
  store.items = [it]
  const update = vi.spyOn(store, 'update').mockResolvedValue(undefined as never)
  const w = mount(ImageRow, { props: { item: it, suggestions: ['схема'] } })
  return { w, update }
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('ImageRow', () => {
  it('показывает название, описание и теги картинки', () => {
    const { w } = setup(item({ caption: 'Весна', description: 'Четыре времени года', tags: ['схема'] }))
    expect((w.find('.ir-cap').element as HTMLInputElement).value).toBe('Весна')
    expect((w.find('.ir-desc').element as HTMLTextAreaElement).value).toBe('Четыре времени года')
    expect(w.text()).toContain('схема')
  })

  it('правка сохраняется при уходе из поля, без правок запроса нет', async () => {
    const { w, update } = setup(item())
    await w.find('.ir-cap').trigger('blur')
    expect(update).not.toHaveBeenCalled()
    await w.find('.ir-cap').setValue('Новое название')
    await w.find('.ir-cap').trigger('blur')
    await flushPromises()
    expect(update).toHaveBeenCalledWith('a', { caption: 'Новое название', description: '', tags: [] })
    expect(w.find('.ir-state').text()).toBe('Не сохранено')
  })

  it('список тегов через запятую, вставленный в поле, разбивается на отдельные теги', async () => {
    const { w } = setup(item())
    await w.find('.tg-box input').trigger('paste', { clipboardData: { getData: () => 'этот-тег, конспект,\nсхема' } })
    expect(w.findAll('.tg-chip').map(c => c.text().replace('✕', '').trim())).toEqual(['#этот-тег', '#конспект', '#схема'])
  })

  it('нажатие на картинку просит открыть окно просмотра', async () => {
    const { w } = setup(item())
    await w.find('.ir-thumb').trigger('click')
    expect(w.emitted('open')![0]).toEqual(['a'])
  })

  it('при уходе со страницы несохранённая правка не теряется', async () => {
    const { w, update } = setup(item())
    await w.find('.ir-desc').setValue('Не успел уйти из поля')
    w.unmount()
    expect(update).toHaveBeenCalledWith('a', { caption: '', description: 'Не успел уйти из поля', tags: [] })
  })
})
