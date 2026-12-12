import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import GameHomeView from '@/views/GameHomeView.vue'
import { useProgressStore } from '@/stores/progress'

// Каталог игр: плитка «Продолжить» ведёт в последний открытый режим, он запоминается в браузере.
beforeEach(() => {
  localStorage.clear()
  // вход: токен и отметка «проверен» лежат в браузере, стор подхватывает их через restore
  localStorage.setItem('progress_token', 'test-token-0123456789')
  localStorage.setItem('progress_verified', '1')
  useProgressStore().restore()
})

describe('каталог игр: «Продолжить»', () => {
  it('без запомненного режима плитки нет', async () => {
    const w = await mountSuspended(GameHomeView, { route: '/game/home' })
    await flushPromises()
    expect(w.find('.gh-last').exists()).toBe(false)
    w.unmount()
  })

  it('запомненный режим показан плиткой со ссылкой на него', async () => {
    localStorage.setItem('gh_last_game', 'quick')
    const w = await mountSuspended(GameHomeView, { route: '/game/home' })
    await flushPromises()
    const tile = w.find('.gh-last a')
    expect(tile.exists()).toBe(true)
    expect(tile.text()).toContain('Продолжить: 5 минут')
    expect(tile.attributes('href')).toBe('/game/home?game=quick')
    w.unmount()
  })

  it('неизвестное значение игнорируется', async () => {
    localStorage.setItem('gh_last_game', 'нет-такого')
    const w = await mountSuspended(GameHomeView, { route: '/game/home' })
    await flushPromises()
    expect(w.find('.gh-last').exists()).toBe(false)
    w.unmount()
  })
})
