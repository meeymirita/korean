import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import PhotoViewer from '@/components/korean/PhotoViewer.vue'

// просмотр фото: увеличенное фото двигается (прокрутка, тянуть), размер меняется ползунком, кнопками и щипком на тачпаде
const opened: ReturnType<typeof mount>[] = []
const open = () => {
  const w = mount(PhotoViewer, { props: { src: 'blob:x', alt: 'Конспект' }, global: { stubs: { Teleport: true } } })
  opened.push(w)
  return w
}
// Esc слушает окно: оставшиеся от прошлых тестов просмотрщики его бы перехватывали
afterEach(() => { for (const w of opened.splice(0)) w.unmount(); vi.restoreAllMocks(); localStorage.clear() })

describe('просмотр фото', () => {
  it('размер от 20 до 400%, фото лежит в прокручиваемой области', async () => {
    const w = open()
    await flushPromises()
    const range = w.find<HTMLInputElement>('input[type=range]')
    expect(range.attributes('min')).toBe('20')
    expect(range.attributes('max')).toBe('400')
    expect(w.find('.pv-scroll').exists()).toBe(true)
    expect(w.find('.pv-scroll .pv-img').exists()).toBe(true)
  })

  it('ползунок и кнопки меняют размер, ширина фото растёт; при крупном фото область «хватается»', async () => {
    const w = open()
    await flushPromises()
    const width = () => parseFloat((w.find('.pv-img').element as HTMLElement).style.width)
    const before = width()
    await w.find('input[type=range]').setValue('300')
    expect(width()).toBeGreaterThan(before * 5)
    expect(w.find('.pv-scroll').classes()).toContain('big')
    await w.find('button[aria-label="Мельче"]').trigger('click')
    expect(w.find('small').text()).toBe('275%')
    await w.find('input[type=range]').setValue('20')
    expect(w.find('.pv-scroll').classes()).not.toContain('big')
  })

  it('щипок на тачпаде (колесо с Ctrl) меняет размер, обычное колесо не трогает его', async () => {
    const w = open()
    await flushPromises()
    await w.find('.pv-scroll').trigger('wheel', { deltaY: -100, ctrlKey: true })
    await flushPromises()
    expect(Number(w.find('small').text().replace('%', ''))).toBeGreaterThan(50)
    const now = w.find('small').text()
    await w.find('.pv-scroll').trigger('wheel', { deltaY: 100 })
    expect(w.find('small').text()).toBe(now)
  })

  it('нажатие на фон закрывает, на само фото нет; Esc закрывает', async () => {
    const w = open()
    await flushPromises()
    await w.find('.pv-img').trigger('click')
    expect(w.emitted('close')).toBeUndefined()
    await w.find('.pv-scroll').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(w.emitted('close')).toHaveLength(2)
  })
})
