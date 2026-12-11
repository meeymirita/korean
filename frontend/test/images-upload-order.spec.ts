import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ImagesUploadView from '@/views/ImagesUploadView.vue'

// страница /upload: у каждой карточки своё гнездо и ручка ⠿, чтобы двигать картинки (перетаскивание само проверяется в браузере)
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, role: () => 'owner', bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

beforeEach(() => {
  URL.createObjectURL = () => 'blob:test'
  URL.revokeObjectURL = () => {}
})

async function pick(w: Awaited<ReturnType<typeof mountSuspended>>, names: string[]) {
  const input = w.find('input[type=file]')
  const files = names.map(n => new File(['x'], n, { type: 'image/png' }))
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
  await flushPromises()
}

describe('страница загрузки картинок: порядок карточек', () => {
  it('одна карточка без ручки, две и больше с ручкой и гнездом на каждую', async () => {
    const w = await mountSuspended(ImagesUploadView)
    await flushPromises()
    await pick(w, ['а.png'])
    expect(w.findAll('.up-item').length).toBe(1)
    expect(w.find('.up-grip').exists()).toBe(false)
    await pick(w, ['б.png', 'в.png'])
    expect(w.findAll('.up-slot').length).toBe(3)
    expect(w.findAll('.up-slot > .up-item').length).toBe(3)
    expect(w.findAll('.up-grip').length).toBe(3)
    expect(w.findAll('.up-item').map(i => i.attributes('data-key')).every(Boolean)).toBe(true)
    expect(w.find('.up-grip').attributes('aria-label')).toBe('Перетащить картинку')
  })
})
