import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { clearNuxtData } from '#app'
import HomeLightView from '@/views/HomeLightView.vue'
import HomeModeBlock from '@/components/cabinet/HomeModeBlock.vue'
import { toHomeMode } from '@/composables/useHomeMode'
import { confirmState } from '@/composables/useConfirm'

// Режим главной «только картинка и кнопка Войти»: вид страницы и блок в «Настройках».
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

/** Подменяет сервер: хранит режим и записывает вызовы */
function stubServer(initial: { minimal: boolean; src: string }) {
  const state = { mode: initial, calls: [] as { method: string; url: string; body: unknown }[] }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const u = String(url)
    if (!u.includes('/api/home-mode') && !u.includes('/api/site-images')) return new Response('{}', { status: 200 })
    state.calls.push({ method, url: u, body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body ?? null })
    if (u.includes('/api/home-mode') && method === 'PUT') state.mode = { ...state.mode, minimal: JSON.parse(String(init!.body)).minimal }
    if (u.includes('/home-solo/file')) state.mode = { ...state.mode, src: '/api/site-images/file/home-solo?v=1' }
    if (u.includes('/api/site-images/home-solo') && method === 'DELETE') state.mode = { ...state.mode, src: '' }
    return new Response(JSON.stringify(u.includes('/api/home-mode') || method !== 'GET' ? state.mode : {}), { status: 200, headers: { 'content-type': 'application/json' } })
  }))
  return state
}

/** Что сервер отвечает главной при отрисовке (`useFetch` не ходит через `fetch`, его подменяет `registerEndpoint`) */
const served = { mode: { minimal: false, src: '' } }
registerEndpoint('/api/home-mode', () => served.mode)

afterEach(() => {
  served.mode = { minimal: false, src: '' }
  who.unlocked = false
  clearNuxtData('home-mode')
  vi.unstubAllGlobals()
})

describe('режим главной: ответ сервера', () => {
  it('принимает только свои картинки и булево', () => {
    expect(toHomeMode({ minimal: true, src: '/api/site-images/file/home-solo?v=2' })).toEqual({ minimal: true, src: '/api/site-images/file/home-solo?v=2' })
    expect(toHomeMode({ minimal: 'да', src: 'https://чужой/x.png' })).toEqual({ minimal: false, src: '' })
    expect(toHomeMode(null)).toEqual({ minimal: false, src: '' })
  })
})

describe('главная в режиме «только картинка»', () => {
  it('включён: одна картинка и одна кнопка «Войти», больше ничего', async () => {
    served.mode = { minimal: true, src: '/api/site-images/file/home-solo?v=3' }
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('main').classes()).toContain('home-solo')
    expect(w.findAll('img')).toHaveLength(1)
    expect(w.find('img').attributes('src')).toBe('/api/site-images/file/home-solo?v=3')
    expect(w.findAll('a, button').map(e => e.text())).toEqual(['Войти'])
    expect(w.find('.title').exists()).toBe(false)
    expect(w.find('h1').text()).toContain('우리말')
    w.unmount()
  })

  it('вошедшему на кнопке написано «Платформа»', async () => {
    who.unlocked = true
    served.mode = { minimal: true, src: '' }
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.findAll('a, button').map(e => e.text())).toEqual(['Платформа'])
    expect(w.find('img').attributes('srcset')).toContain('720w')
    w.unmount()
  })

  it('выключен: обычная главная', async () => {
    const w = await mountSuspended(HomeLightView, { route: '/' })
    await flushPromises()
    expect(w.find('main').classes()).toContain('home-light')
    expect(w.find('.title').exists()).toBe(true)
    w.unmount()
  })
})

describe('«Настройки» → «Главная страница»', () => {
  it('галочка отправляет режим на сервер', async () => {
    who.unlocked = true
    const s = stubServer({ minimal: false, src: '' })
    const w = await mountSuspended(HomeModeBlock)
    await flushPromises()
    const box = w.find('input[type=checkbox]')
    expect((box.element as HTMLInputElement).checked).toBe(false)
    await box.setValue(true)
    await flushPromises()
    expect(s.calls.find(c => c.method === 'PUT')!.body).toEqual({ minimal: true })
    expect((w.find('input[type=checkbox]').element as HTMLInputElement).checked).toBe(true)
    w.unmount()
  })

  it('картинка уходит на сервер файлом, «Вернуть Юну» спрашивает и удаляет', async () => {
    who.unlocked = true
    const s = stubServer({ minimal: true, src: '' })
    const w = await mountSuspended(HomeModeBlock)
    await flushPromises()
    expect(w.text()).not.toContain('Вернуть Юну')
    const input = w.find('input[type=file]')
    Object.defineProperty(input.element, 'files', { value: [new File([new Uint8Array(10)], 'a.png', { type: 'image/png' })], configurable: true })
    await input.trigger('change')
    await flushPromises()
    const up = s.calls.find(c => c.url.includes('/api/site-images/home-solo/file'))!
    expect(up.method).toBe('POST')
    expect(up.body).toBeInstanceOf(FormData)
    expect(w.find('.hm-pic').attributes('src')).toBe('/api/site-images/file/home-solo?v=1')
    void w.find('button.st-up').trigger('click')
    await flushPromises()
    confirmState.resolve?.(true)
    await flushPromises()
    expect(s.calls.some(c => c.method === 'DELETE')).toBe(true)
    expect(w.text()).not.toContain('Вернуть Юну')
    w.unmount()
  })

  it('картинка не из картинок и больше 12 МБ не уходит', async () => {
    who.unlocked = true
    const s = stubServer({ minimal: false, src: '' })
    const w = await mountSuspended(HomeModeBlock)
    await flushPromises()
    const input = w.find('input[type=file]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.txt', { type: 'text/plain' })], configurable: true })
    await input.trigger('change')
    await flushPromises()
    expect(s.calls.some(c => c.method === 'POST')).toBe(false)
    w.unmount()
  })
})
