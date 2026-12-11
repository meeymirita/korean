import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import GrammarPicsWindow from '@/components/korean/GrammarPicsWindow.vue'
import { useImagesStore, type ImageItem } from '@/stores/images'

// окно «Фото» карточки грамматики: слева картинки библиотеки с тегом грамматики, справа выбранная (вёрстка проверяется в браузере)
const item = (id: string, tags: string[], over: Partial<ImageItem> = {}): ImageItem => ({ id, name: `${id}.png`, caption: '', description: '', tags, mime: 'image/png', size: 1, width: 10, height: 10, created: 1, ...over })

function setup(props: Record<string, unknown>, items: ImageItem[]) {
  const store = useImagesStore()
  store.items = items
  vi.spyOn(store, 'blobUrl').mockImplementation(async (id, kind) => `blob:${id}/${kind}`)
  return mount(GrammarPicsWindow, { props: { open: true, title: '여기 / 거기 / 저기', tag: '여기-거기-저기', ...props }, global: { stubs: { Teleport: true } } })
}

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.restoreAllMocks())

describe('GrammarPicsWindow', () => {
  it('слева только картинки с тегом грамматики, первая выбрана справа', async () => {
    const w = setup({}, [item('a', ['여기-거기-저기'], { caption: 'Конспект' }), item('b', ['들']), item('c', ['여기-거기-저기', 'таблица'], { caption: 'Таблица', description: 'Формы' })])
    await flushPromises()
    expect(w.findAll('.gp-thumb').map(b => b.attributes('aria-label'))).toEqual(['Конспект', 'Таблица'])
    expect(w.find('.gp-info b').text()).toBe('Конспект')
    expect(w.find('.gp-left small').text()).toContain('Картинок: 2')
  })

  it('нажатие на картинку слева открывает её справа: название, описание, теги', async () => {
    const w = setup({}, [item('a', ['여기-거기-저기']), item('c', ['여기-거기-저기', 'таблица'], { caption: 'Таблица', description: 'Формы' })])
    await flushPromises()
    await w.findAll('.gp-thumb')[1]!.trigger('click')
    await flushPromises()
    expect(w.find('.gp-info b').text()).toBe('Таблица')
    expect(w.find('.gp-info p').text()).toBe('Формы')
    expect(w.findAll('.gp-tags i').map(i => i.text())).toEqual(['#여기-거기-저기', '#таблица'])
    expect(w.findAll('.gp-thumb')[1]!.classes()).toContain('on')
    expect(w.find('.gp-stage img').attributes('src')).toBe('blob:c/file')
  })

  it('без картинок подсказка, как их добавить', async () => {
    const w = setup({}, [item('b', ['들'])])
    await flushPromises()
    expect(w.findAll('.gp-thumb').length).toBe(0)
    expect(w.find('.gp-none').text()).toContain('#여기-거기-저기')
  })

  it('крестик просит закрыть окно', async () => {
    const w = setup({}, [])
    await w.find('.gp-x').trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
  })
})
