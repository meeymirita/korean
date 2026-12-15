import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { confirmState } from '@/composables/useConfirm'
import KeyboardView from '@/views/korean/KeyboardView.vue'
import { keysOfText } from '@/lib/hangulKeys'

// Статистика «Печати на корейском» на сервере: чтение, разовый перенос из браузера, запись раунда, сброс; у гостя запросов нет.
/** вход подменён: настоящий без сервера невозможен */
const who = vi.hoisted(() => ({ owner: true }))
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => !who.owner, bearer: () => 'токен сеанс' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

const round = (over = {}) => ({ t: Date.now(), level: 'words', cpm: 120, acc: 97, sec: 40, keys: 80, err: 2, ...over })
type Data = { rounds: ReturnType<typeof round>[]; keys: Record<string, { hit: number; miss: number }> }

/** Подменяет сервер: хранит статистику и записывает вызовы */
function stubServer(initial: Data) {
  const state = { data: initial, calls: [] as { method: string; body: unknown }[] }
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!String(url).includes('/api/keyboard-stats')) return new Response('{}', { status: 200 })
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(String(init.body)) : null
    state.calls.push({ method, body })
    if (method === 'POST') {
      const keys = { ...state.data.keys }
      for (const [k, v] of Object.entries(body.keys as Data['keys'])) keys[k] = { hit: (keys[k]?.hit ?? 0) + v.hit, miss: (keys[k]?.miss ?? 0) + v.miss }
      state.data = { rounds: [...state.data.rounds, body.round], keys }
    } else if (method === 'PUT' && !state.data.rounds.length) state.data = body
    else if (method === 'DELETE') state.data = { rounds: [], keys: {} }
    return new Response(JSON.stringify(state.data), { status: 200 })
  }))
  return state
}

afterEach(() => {
  who.owner = true
  localStorage.clear()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

const mount = async () => {
  const w = await mountSuspended(KeyboardView, { route: '/game/home?game=keyboard' })
  await flushPromises()
  return w
}

describe('«Печать на корейском»: статистика на сервере', () => {
  it('показывает то, что на сервере', async () => {
    const s = stubServer({ rounds: [round({ cpm: 150 })], keys: { KeyR: { hit: 6, miss: 4 } } })
    const w = await mount()
    expect(s.calls.map(c => c.method)).toEqual(['GET'])
    expect(w.find('.tile b').text()).toBe('150')
    w.unmount()
  })

  it('пока на сервере пусто, накопленное в браузере уходит туда один раз', async () => {
    const local = { rounds: [round({ cpm: 77 })], keys: {} }
    localStorage.setItem('kb_stats', JSON.stringify(local))
    const s = stubServer({ rounds: [], keys: {} })
    const w = await mount()
    expect(s.calls.map(c => c.method)).toEqual(['GET', 'PUT'])
    expect(s.data.rounds[0]!.cpm).toBe(77)
    expect(w.find('.tile b').text()).toBe('77')
    w.unmount()
  })

  it('законченный раунд уходит на сервер и складывается с прежним', async () => {
    sessionStorage.setItem('ui_kb_level', JSON.stringify('letters'))
    const s = stubServer({ rounds: [round({ cpm: 90 })], keys: {} })
    const w = await mount()
    const input = w.find('input.catch')
    for (let i = 0; i < 14 && !w.find('.res-title').exists(); i++) {
      const text = w.findAll('.target .ch').map(c => c.text()).join('')
      for (const { key } of keysOfText(text)) await input.trigger('keydown', { code: key.code, shiftKey: key.shift })
    }
    await flushPromises()
    const post = s.calls.find(c => c.method === 'POST')!
    expect(post.body).toMatchObject({ round: { level: 'letters', err: 0 } })
    expect(s.data.rounds).toHaveLength(2)
    expect(w.find('.stats').text()).toContain('2')
    w.unmount()
  })

  it('«Сбросить» после подтверждения стирает и на сервере', async () => {
    const s = stubServer({ rounds: [round()], keys: {} })
    const w = await mount()
    void w.find('.stats .link').trigger('click')
    await flushPromises()
    confirmState.resolve?.(true)
    await flushPromises()
    expect(s.calls.map(c => c.method)).toContain('DELETE')
    expect(s.data.rounds).toHaveLength(0)
    expect(w.find('.stats').text()).toContain('Пока пусто')
    w.unmount()
  })

  it('у гостя запросов к серверу нет и в браузер ничего не пишется', async () => {
    who.owner = false
    const s = stubServer({ rounds: [round()], keys: {} })
    const w = await mount()
    expect(s.calls).toEqual([])
    expect(w.find('.stats').text()).toContain('Пока пусто')
    w.unmount()
  })
})
