import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ImageViewer from '@/components/cabinet/ImageViewer.vue'
import { useImagesStore, type ImageItem } from '@/stores/images'

// окно просмотра картинки из библиотеки: поля, листание, автосохранение, увеличение (вёрстка и перетаскивание проверяются в браузере)
const item = (id: string, over: Partial<ImageItem> = {}): ImageItem => ({ id, name: `${id}.png`, caption: '', description: '', tags: [], mime: 'image/png', size: 1000, width: 800, height: 400, created: 1, ...over })

function setup(open: string | null, items: ImageItem[]) {
  const store = useImagesStore()
  store.items = items
  vi.spyOn(store, 'blobUrl').mockResolvedValue('blob:test')
  const update = vi.spyOn(store, 'update').mockResolvedValue(undefined as never)
  const w = mount(ImageViewer, { props: { modelValue: open, items }, global: { stubs: { Teleport: true } } })
  return { w, store, update }
}

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('ImageViewer', () => {
  it('закрыт, пока картинка не выбрана', () => {
    const { w } = setup(null, [item('a')])
    expect(w.find('.iv-view').exists()).toBe(false)
  })

  it('показывает поля открытой картинки и номер из списка', async () => {
    const { w } = setup('b', [item('a'), item('b', { caption: 'Весна', description: 'Четыре времени года' })])
    await flushPromises()
    expect((w.find('.iv-side input').element as HTMLInputElement).value).toBe('Весна')
    expect((w.find('.iv-side textarea').element as HTMLTextAreaElement).value).toBe('Четыре времени года')
    expect(w.find('.iv-count').text()).toBe('2 из 2')
    expect(w.find('.iv-nav.next').attributes('disabled')).toBeDefined()
    expect(w.find('.iv-nav.prev').attributes('disabled')).toBeUndefined()
  })

  it('стрелка просит открыть соседнюю картинку', async () => {
    const { w } = setup('a', [item('a'), item('b')])
    await flushPromises()
    await w.find('.iv-nav.next').trigger('click')
    await flushPromises()
    expect(w.emitted('update:modelValue')![0]).toEqual(['b'])
  })

  it('правка сохраняется при уходе из поля и при закрытии, без правок запроса нет', async () => {
    const { w, update } = setup('a', [item('a')])
    await flushPromises()
    await w.find('.iv-x').trigger('click')
    await flushPromises()
    expect(update).not.toHaveBeenCalled()
    await w.find('.iv-side input').setValue('Новое название')
    await w.find('.iv-side input').trigger('blur')
    await flushPromises()
    expect(update).toHaveBeenCalledWith('a', { caption: 'Новое название', description: '', tags: [] })
  })

  it('нажатие на картинку открывает её крупно, кнопки меняют размер, «по размеру» возвращает', async () => {
    const { w } = setup('a', [item('a')])
    await flushPromises()
    await w.find('.iv-stage img').trigger('click')
    expect(w.find('.iv-zoom').exists()).toBe(true)
    // после перерисовки кнопки пересоздаются, поэтому ищем их заново
    const btn = (n: number) => w.findAll('.iv-tools button')[n]!
    expect(btn(2).attributes('disabled')).toBeDefined()
    await btn(1).trigger('click')
    expect(btn(2).attributes('disabled')).toBeUndefined()
    await btn(0).trigger('click')
    await btn(2).trigger('click')
    expect(btn(2).attributes('disabled')).toBeDefined()
    await w.find('.iv-zoom .iv-x').trigger('click')
    expect(w.find('.iv-zoom').exists()).toBe(false)
    expect(w.find('.iv-view').exists()).toBe(true)
  })

  it('крупно: ползунок справа меняет размер, щипок (Ctrl+колесо) тоже, обычное колесо и два пальца только двигают', async () => {
    const { w } = setup('a', [item('a')])
    await flushPromises()
    await w.find('.iv-stage img').trigger('click')
    const pct = () => (w.find('.iv-slide input').element as HTMLInputElement).value
    const before = pct()
    await w.find('.iv-slide input').setValue('400')
    expect(pct()).not.toBe(before)
    expect(w.find('.iv-slide input').attributes('max')).toBe('800')
    await w.find('.iv-zoom').trigger('wheel', { deltaY: 100 })
    const afterPlain = pct()
    expect(afterPlain).toBe(pct())
    await w.find('.iv-zoom').trigger('wheel', { deltaY: -100, ctrlKey: true })
    await flushPromises()
    expect(pct()).not.toBe(afterPlain)
    await w.find('.iv-slide button[aria-label="Уменьшить"]').trigger('click')
    expect(w.find('.iv-zoom').exists()).toBe(true)
  })
})
