import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import ImageTagManager from '@/components/cabinet/ImageTagManager.vue'
import { useImagesStore, type ImageItem } from '@/stores/images'

// все теги картинок одним списком: переименовать, слить, убрать у всех
const item = (id: string, tags: string[]): ImageItem => ({ id, name: `${id}.png`, caption: '', description: '', tags, mime: 'image/png', size: 1, width: 1, height: 1, created: 1 })

function setup() {
  const store = useImagesStore()
  store.items = [item('a', ['схема', 'ошибка']), item('b', ['ошибка']), item('c', ['схема', 'ошибка-2']), item('d', [])]
  // сервер не нужен: сохранение принимается, а список меняется, как у настоящего store
  const update = vi.fn(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', update)
  return { store, update }
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useImagesStore.retag', () => {
  it('переименовывает тег только у картинок, где он есть', async () => {
    const { store, update } = setup()
    expect(await store.retag('ошибка', 'ошибки')).toBe(2)
    expect(update).toHaveBeenCalledTimes(2)
    expect(store.items.map(i => i.tags)).toEqual([['схема', 'ошибки'], ['ошибки'], ['схема', 'ошибка-2'], []])
  })

  it('сливает с уже стоящим тегом без дублей', async () => {
    const { store } = setup()
    await store.retag('ошибка', 'схема')
    expect(store.items[0]!.tags).toEqual(['схема'])
    expect(store.items[1]!.tags).toEqual(['схема'])
  })

  it('null убирает тег у всех, пустое имя отклоняется', async () => {
    const { store } = setup()
    await expect(store.retag('схема', '  #  ')).rejects.toThrow()
    expect(await store.retag('схема', null)).toBe(2)
    expect(store.items.map(i => i.tags)).toEqual([['ошибка'], ['ошибка'], ['ошибка-2'], []])
  })
})

describe('ImageTagManager', () => {
  it('показывает теги с числом картинок, частые сверху, и ищет по названию', async () => {
    setup()
    const w = mount(ImageTagManager, { props: { active: '' }, global: { stubs: { Teleport: true } } })
    expect(w.findAll('.itm-name').map(n => n.text())).toEqual(['#ошибка', '#схема', '#ошибка-2'])
    expect(w.findAll('.itm-n')[0]!.text()).toBe('2 картинки')
    await w.find('.itm-find').setValue('сх')
    expect(w.findAll('.itm-name').map(n => n.text())).toEqual(['#схема'])
  })

  it('«Показать» просит отфильтровать по тегу', async () => {
    setup()
    const w = mount(ImageTagManager, { props: { active: '' }, global: { stubs: { Teleport: true } } })
    await w.findAll('.itm-row')[1]!.findAll('button')[0]!.trigger('click')
    await flushPromises()
    expect(w.emitted('show')![0]).toEqual(['схема'])
  })
})
