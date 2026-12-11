import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useImagesStore, type ImageItem } from '@/stores/images'

// свой порядок «Картинок»: перестановка на месте и отправка на сервер (само перетаскивание проверяется в браузере)
const item = (id: string): ImageItem => ({ id, name: `${id}.png`, caption: '', description: '', tags: [], mime: 'image/png', size: 1, width: 1, height: 1, created: 1 })

beforeEach(() => {
  setActivePinia(createPinia())
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('stores/images: порядок', () => {
  it('move переставляет картинку до или после соседа', () => {
    const s = useImagesStore()
    s.items = ['a', 'b', 'c', 'd'].map(item)
    s.move('a', 'c', true)
    expect(s.items.map(i => i.id)).toEqual(['b', 'c', 'a', 'd'])
    s.move('d', 'b', false)
    expect(s.items.map(i => i.id)).toEqual(['d', 'b', 'c', 'a'])
    s.move('a', 'нет', true)
    expect(s.items.map(i => i.id)).toEqual(['d', 'b', 'c', 'a'])
  })

  it('saveOrder отправляет все id сверху вниз на /api/images/order', async () => {
    const s = useImagesStore()
    s.items = ['a', 'b', 'c'].map(item)
    s.move('c', 'a', false)
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"ok":true}', { status: 200 }))
    await s.saveOrder()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(String(url)).toContain('/api/images/order')
    expect((init as RequestInit).method).toBe('PUT')
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ ids: ['c', 'a', 'b'] })
  })

  it('ошибка сервера при сохранении порядка выбрасывается наружу', async () => {
    const s = useImagesStore()
    s.items = ['a', 'b'].map(item)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 500 }))
    await expect(s.saveOrder()).rejects.toThrow()
  })
})
