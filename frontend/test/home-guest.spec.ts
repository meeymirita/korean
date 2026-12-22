import { afterEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import HomeLightView from '@/views/HomeLightView.vue'

// Главная `/`: без входа по токену скрыты «О платформе», «История изменений», «Рост платформы», «что здесь есть», «Войти по токену» и быстрые ссылки.
/** вход подменён: настоящий без сервера невозможен */
const who = vi.hoisted(() => ({ unlocked: false }))
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => who.unlocked }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

afterEach(() => {
  who.unlocked = false
})

const HIDDEN = ['О платформе', 'История изменений', 'Рост платформы', 'что здесь есть', 'Войти по токену', '5 минут', 'Сегодня', 'Игры', 'Игра на слова', 'о платформе →']

describe('главная: без входа и со входом', () => {
  it('без токена скрыто лишнее, остаётся вход, «Продолжить» и «Большой словарь»', async () => {
    const w = await mountSuspended(HomeLightView, { route: '/' })
    const texts = [...w.findAll('a, button')].map(e => e.text().replace(/\s+/g, ' ').trim())
    for (const t of HIDDEN) expect(texts.some(x => x.includes(t)), t).toBe(false)
    expect(texts.some(x => x.startsWith('Войти'))).toBe(true)
    expect(texts.some(x => x.startsWith('Продолжить'))).toBe(true)
    expect(texts).toContain('Большой словарь')
    expect(w.findComponent({ name: 'HomeGuideDrawer' }).exists()).toBe(false)
    w.unmount()
  })

  it('закат, пауза и смена фразы работают независимо', async () => {
    const w = await mountSuspended(HomeLightView, { route: '/' })
    const first = w.get('.pair').text()
    await w.get('.sun').trigger('click')
    await w.get('.pause').trigger('click')
    expect(w.get('main').classes()).toEqual(expect.arrayContaining(['evening', 'paused']))
    expect(w.get('.pair').text()).toBe(first)
    await w.get('.phrase').trigger('click')
    expect(w.get('.pair').text()).not.toBe(first)
    await w.get('.sun').trigger('click')
    expect(w.get('main').classes()).not.toContain('evening')
    expect(w.get('main').classes()).toContain('paused')
    w.unmount()
  })

  it('со входом всё на месте', async () => {
    who.unlocked = true
    const w = await mountSuspended(HomeLightView, { route: '/' })
    const texts = [...w.findAll('a, button')].map(e => e.text().replace(/\s+/g, ' ').trim())
    for (const t of ['О платформе', 'История изменений', 'Рост платформы', 'что здесь есть', '5 минут', 'Сегодня', 'Игры']) expect(texts.some(x => x.includes(t)), t).toBe(true)
    w.unmount()
  })
})
