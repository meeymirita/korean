import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ImagesTab from '@/components/cabinet/ImagesTab.vue'
import { useImagesStore, type ImageItem } from '@/stores/images'

// «Показывать по N в ряд» над плитками библиотеки картинок: 2–7, выбор помнится, пустое поле = само по ширине
const mk = (n: number): ImageItem[] => Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(16, '0'), name: `${i}.png`, caption: '', description: '', tags: [], mime: 'image/png', size: 1, width: 1, height: 1, created: i, kind: 'gallery' }) as unknown as ImageItem)

async function setup() {
  const store = useImagesStore()
  vi.spyOn(store, 'load').mockResolvedValue(undefined as never)
  vi.spyOn(store, 'blobUrl').mockResolvedValue('blob:x' as never)
  store.items = mk(30)
  store.loaded = true
  const w = mount(ImagesTab, { global: { stubs: { Teleport: true, RouterLink: { template: '<a><slot /></a>' } } } })
  await flushPromises()
  return w
}

beforeEach(() => {
  setActivePinia(createPinia())
  localStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

describe('сетка «Картинок»: сколько в ряд', () => {
  it('по умолчанию «авто»: колонки считаются по ширине, 21 плитка', async () => {
    const w = await setup()
    const input = w.find<HTMLInputElement>('.im-cols input')
    expect(input.exists()).toBe(true)
    expect(input.element.value).toBe('')
    expect(w.find('.im-grid').classes()).not.toContain('fixed')
    expect(w.findAll('.im-slot')).toHaveLength(21)
  })

  it('число ставит столько колонок, держится в пределах 2–7 и запоминается', async () => {
    const w = await setup()
    const input = w.find<HTMLInputElement>('.im-cols input')
    await input.setValue('4')
    expect(w.find('.im-grid').attributes('style')).toContain('--im-cols: 4')
    expect(localStorage.getItem('images_cols')).toBe('4')
    expect(w.findAll('.im-slot')).toHaveLength(24) // целые ряды: 6 рядов по 4
    await input.setValue('12')
    expect(w.find('.im-grid').attributes('style')).toContain('--im-cols: 7')
    await input.setValue('1')
    expect(w.find('.im-grid').attributes('style')).toContain('--im-cols: 2')
    await input.setValue('')
    expect(w.find('.im-grid').classes()).not.toContain('fixed')
    expect(localStorage.getItem('images_cols')).toBe('0')
  })

  it('сохранённое число подхватывается при открытии', async () => {
    localStorage.setItem('images_cols', '6')
    const w = await setup()
    expect(w.find<HTMLInputElement>('.im-cols input').element.value).toBe('6')
    expect(w.find('.im-grid').attributes('style')).toContain('--im-cols: 6')
  })
})
