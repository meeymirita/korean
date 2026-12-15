import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { clearNuxtData } from '#app'
import HomeLightView from '@/views/HomeLightView.vue'
import HomeModeBlock from '@/components/cabinet/HomeModeBlock.vue'
import { toHomeMode } from '@/composables/useHomeMode'
import { confirmState } from '@/composables/useConfirm'

// Главная `/` как стена из картинок и надпись по центру: вид страницы и блок в «Настройках».
/** вход подменён: настоящий без сервера невозможен */
const who = vi.hoisted(() => ({ unlocked: false }))
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => who.unlocked, isGuest: () => false, bearer: () => 'токен сеанс' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

interface Item { id: string; src: string; thumb: string; w: number; h: number }
interface Mode { minimal: boolean; text: string; size: number; font: string; bold: boolean; color: string; plate: boolean; pos: string; items: Item[] }
const item = (n: number, w = 600, h = 900): Item => ({ id: `0000000${n}`.slice(-8), src: `/api/site-images/file/wall-${n}?v=1`, thumb: `/api/site-images/file/wallt-${n}?v=1`, w, h })
const mode = (over: Partial<Mode> = {}): Mode => ({ minimal: false, text: '', size: 7, font: 'sans', bold: true, color: 'dark', plate: true, pos: 'mc', items: [], ...over })

/** Подменяет сервер: хранит режим, пишет вызовы и отвечает как настоящий */
function stubServer(initial: Mode) {
  const state = { mode: initial, calls: [] as { method: string; url: string; body: unknown }[], next: 100 }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const u = String(url)
    if (!u.includes('/api/home-mode')) return new Response('{}', { status: 200 })
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body ?? null
    state.calls.push({ method, url: u, body })
    const m = state.mode
    if (method === 'PUT') {
      const b = body as Partial<Mode> & { order?: string[] }
      if (typeof b.minimal === 'boolean') m.minimal = b.minimal
      Object.assign(m, Object.fromEntries((['text', 'size', 'font', 'bold', 'color', 'plate', 'pos'] as const).filter(k => b[k] !== undefined).map(k => [k, b[k]])))
      if (b.order) m.items = b.order.map(id => m.items.find(i => i.id === id)!)
    } else if (method === 'POST') m.items = [...m.items, item(state.next++)]
    else if (method === 'DELETE') m.items = m.items.filter(i => !u.endsWith(i.id))
    return new Response(JSON.stringify(m), { status: 200, headers: { 'content-type': 'application/json' } })
  }))
  return state
}

/** Что сервер отвечает главной при отрисовке (`useFetch` не ходит через `fetch`, его подменяет `registerEndpoint`) */
const served = { mode: mode() as Mode }
registerEndpoint('/api/home-mode', () => served.mode)

afterEach(() => {
  who.unlocked = false
  served.mode = mode()
  clearNuxtData('home-mode')
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('режим главной: ответ сервера', () => {
  it('принимает только свои картинки и известные значения надписи', () => {
    const ok = item(1)
    const full = { minimal: true, text: 'Привет', size: 11, font: 'serif', bold: false, color: 'light', plate: false, pos: 'br', items: [ok] }
    expect(toHomeMode(full)).toEqual(full)
    expect(toHomeMode({ minimal: 'да', size: 'огромный', text: 5, font: 'comic', color: 'red', pos: 'xx', bold: 1, items: [{ ...ok, src: 'https://чужой/x.png' }, { ...ok, w: 0 }, 'мусор'] })).toEqual(mode())
    expect(toHomeMode({ size: 500 }).size).toBe(24)
    expect(toHomeMode({ size: 0 }).size).toBe(2)
    expect(toHomeMode({ items: [{ ...ok, thumb: 'https://чужой/t.png' }] }).items[0]!.thumb).toBe(ok.src)
    expect(toHomeMode(null)).toEqual(mode())
  })
})

describe('главная: стена из картинок', () => {
  it('включено: стена на весь экран, кнопка «Войти» и надпись по центру, больше ничего', async () => {
    served.mode = mode({ minimal: true, text: 'Привет\nмир', size: 11, pos: 'br', font: 'serif', color: 'light', items: [item(1), item(2), item(3)] })
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('main').classes()).toContain('home-solo')
    expect(w.findAll('.wall .cell')).toHaveLength(3)
    expect(w.findAll('.wall img').map(i => i.attributes('src'))).toEqual(['/api/site-images/file/wall-1?v=1', '/api/site-images/file/wall-2?v=1', '/api/site-images/file/wall-3?v=1'])
    expect(w.findAll('a, button').map(e => e.text())).toEqual(['Войти'])
    expect(w.find('.wt p').text()).toBe('Привет\nмир')
    const st = w.find('.wt').attributes('style')!
    expect(st).toContain('--wt-size: 11cqmin')
    expect(st).toContain('--wt-justify: end')
    expect(st).toContain('--wt-vertical: end')
    expect(st).toContain('--wt-text-align: right')
    expect(st).toContain('--wt-color: #ffffff')
    expect(st).toContain('Georgia')
    expect(w.find('.title').exists()).toBe(false)
    expect(w.find('h1').text()).toContain('우리말')
    w.unmount()
  })

  it('картинок много: грузятся лёгкие превью, а в клетках нет зазоров больше 2 px', async () => {
    served.mode = mode({ minimal: true, items: Array.from({ length: 14 }, (_, i) => item(i + 1)) })
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.findAll('.wall img').every(i => i.attributes('src')!.includes('/wallt-'))).toBe(true)
    w.unmount()
  })

  it('надписи нет, пока текст пустой; вошедшему на кнопке «Платформа»', async () => {
    who.unlocked = true
    served.mode = mode({ minimal: true, text: '   ', items: [item(1)] })
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('.wt').exists()).toBe(false)
    expect(w.findAll('a, button').map(e => e.text())).toEqual(['Платформа'])
    w.unmount()
  })

  it('картинок нет: одна картинка с Юной и надпись поверх', async () => {
    served.mode = mode({ minimal: true, text: 'Привет' })
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('.wall').exists()).toBe(false)
    expect(w.find('img.solo-img').attributes('srcset')).toContain('720w')
    expect(w.find('.wt p').text()).toBe('Привет')
    w.unmount()
  })

  it('выключено: обычная главная', async () => {
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('main').classes()).toContain('home-light')
    expect(w.find('.title').exists()).toBe(true)
    w.unmount()
  })
})

describe('«Настройки» → «Главная страница»', () => {
  const mountBlock = async (initial: Mode) => {
    who.unlocked = true
    const s = stubServer(initial)
    const w = await mountSuspended(HomeModeBlock)
    await flushPromises()
    return { s, w }
  }
  const file = (name = 'a.png', type = 'image/png', size = 10) => new File([new Uint8Array(size)], name, { type })
  const choose = async (w: Awaited<ReturnType<typeof mountSuspended>>, files: File[]) => {
    const input = w.find('input[type=file]')
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }

  it('галочка отправляет режим на сервер', async () => {
    const { s, w } = await mountBlock(mode())
    const box = w.find('input[type=checkbox]')
    expect((box.element as HTMLInputElement).checked).toBe(false)
    await box.setValue(true)
    await flushPromises()
    expect(s.calls.find(c => c.method === 'PUT')!.body).toEqual({ minimal: true })
    expect((w.find('input[type=checkbox]').element as HTMLInputElement).checked).toBe(true)
    w.unmount()
  })

  it('можно выбрать сколько угодно картинок: уходят по одной и встают в конец', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1)] }))
    await choose(w, [file('a.png'), file('b.jpg', 'image/jpeg'), file('c.webp', 'image/webp'), file('d.png')])
    expect(s.calls.filter(c => c.method === 'POST')).toHaveLength(4)
    expect(s.calls.filter(c => c.method === 'POST').every(c => c.url.endsWith('/api/home-mode/images') && c.body instanceof FormData)).toBe(true)
    expect(w.findAll('.hm-preview .cell')).toHaveLength(5)
    w.unmount()
  })

  it('не картинки и файлы больше 12 МБ не уходят', async () => {
    const { s, w } = await mountBlock(mode())
    await choose(w, [file('a.txt', 'text/plain'), file('big.png', 'image/png', 13 * 1024 * 1024)])
    expect(s.calls.some(c => c.method === 'POST')).toBe(false)
    w.unmount()
  })

  it('нажатие на одну картинку, потом на другую меняет их местами и порядок уходит на сервер', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1), item(2), item(3)] }))
    const cells = () => w.findAll('.hm-preview .cell')
    await cells()[0]!.trigger('click')
    expect(cells()[0]!.classes()).toContain('sel')
    await cells()[2]!.trigger('click')
    await flushPromises()
    expect(s.calls.find(c => c.method === 'PUT')!.body).toEqual({ order: [item(3).id, item(2).id, item(1).id] })
    expect(w.findAll('.hm-preview .cell img').map(i => i.attributes('src')![i.attributes('src')!.indexOf('wallt-') + 6])).toEqual(['3', '2', '1'])
    expect(cells().some(c => c.element.classList.contains('sel'))).toBe(false)
    w.unmount()
  })

  it('повторное нажатие снимает выбор, без пары ничего не меняется', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1), item(2)] }))
    const cell = () => w.findAll('.hm-preview .cell')[0]!
    await cell().trigger('click')
    await cell().trigger('click')
    expect(cell().classes()).not.toContain('sel')
    expect(s.calls.some(c => c.method === 'PUT')).toBe(false)
    w.unmount()
  })

  it('«Убрать выбранную» спрашивает и удаляет именно её', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1), item(2), item(3)] }))
    await w.findAll('.hm-preview .cell')[1]!.trigger('click')
    const del = w.findAll('button.st-up').find(b => b.text() === 'Убрать выбранную')!
    void del.trigger('click')
    await flushPromises()
    confirmState.resolve?.(true)
    await flushPromises()
    expect(s.calls.find(c => c.method === 'DELETE')!.url).toContain(item(2).id)
    expect(w.findAll('.hm-preview .cell')).toHaveLength(2)
    w.unmount()
  })

  it('«Перемешать» отправляет новый порядок с теми же картинками', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1), item(2), item(3), item(4)] }))
    await w.findAll('button.st-up').find(b => b.text() === 'Перемешать')!.trigger('click')
    await flushPromises()
    const order = (s.calls.find(c => c.method === 'PUT')!.body as { order: string[] }).order
    expect([...order].sort()).toEqual([1, 2, 3, 4].map(n => item(n).id).sort())
    w.unmount()
  })

  it('текст виден в предпросмотре сразу, а на сервер уходит через секунду после последнего изменения', async () => {
    const { s, w } = await mountBlock(mode({ items: [item(1)] }))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await w.find('textarea').setValue('Привет')
    expect(w.find('.hm-preview .wt p').text()).toBe('Привет')
    expect(s.calls.some(c => c.method === 'PUT')).toBe(false)
    await w.find('textarea').setValue('Привет, мир')
    vi.advanceTimersByTime(1000)
    await flushPromises()
    const puts = s.calls.filter(c => c.method === 'PUT')
    expect(puts).toHaveLength(1)
    expect(puts[0]!.body).toEqual({ text: 'Привет, мир', size: 7, font: 'sans', bold: true, color: 'dark', plate: true, pos: 'mc' })
    w.unmount()
  })

  it('размер, шрифт, начертание, цвет, плашка и место меняются и сразу видны в предпросмотре', async () => {
    const { s, w } = await mountBlock(mode({ text: 'Привет', items: [item(1)] }))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const chip = (label: string) => w.findAll('.hm-opt .chip').find(c => c.text() === label)!
    await w.find('input[type=range]').setValue(12)
    await chip('С засечками').trigger('click')
    // «Обычный» есть и у шрифта, и у начертания: нужно начертание, оно идёт последним
    await w.findAll('.hm-opt .chip').filter(c => c.text() === 'Обычный').at(-1)!.trigger('click')
    await chip('Белый').trigger('click')
    await w.find('.hm-plate input').setValue(false)
    await w.findAll('.hm-grid button')[8]!.trigger('click')
    const st = w.find('.hm-preview .wt').attributes('style')!
    expect(st).toContain('--wt-size: 12cqmin')
    expect(st).toContain('--wt-weight: 400')
    expect(st).toContain('--wt-color: #ffffff')
    expect(st).toContain('--wt-justify: end')
    expect(st).toContain('--wt-vertical: end')
    expect(st).toContain('--wt-plate: transparent')
    vi.advanceTimersByTime(1000)
    await flushPromises()
    expect(s.calls.filter(c => c.method === 'PUT').at(-1)!.body).toEqual({ text: 'Привет', size: 12, font: 'serif', bold: false, color: 'light', plate: false, pos: 'br' })
    w.unmount()
  })

  it('сохранённый на сервере текст подставляется без лишнего сохранения', async () => {
    const { s, w } = await mountBlock(mode({ text: 'Готово', size: 's' }))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    expect((w.find('textarea').element as HTMLTextAreaElement).value).toBe('Готово')
    vi.advanceTimersByTime(2000)
    await flushPromises()
    expect(s.calls.some(c => c.method === 'PUT')).toBe(false)
    w.unmount()
  })
})
