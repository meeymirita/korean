import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import GrammarView from '@/views/korean/GrammarView.vue'
import { useSiteImagesStore } from '@/stores/siteImages'

// скрытие вкладок грамматики в режиме редактирования: кнопка «Вкладки», окно с галочками, запоминание в браузере
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

const tabs = (w: Awaited<ReturnType<typeof mountSuspended>>) => w.findAll('.gparts .gpart').map(b => b.find('b').text())

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  document.body.innerHTML = ''
})

describe('страница грамматики: скрытие вкладок', () => {
  it('без режима редактирования кнопки «Вкладки» нет, все вкладки на месте', async () => {
    useSiteImagesStore().setEditMode(false)
    const w = await mountSuspended(GrammarView)
    await flushPromises()
    expect(w.find('.gparts-edit').exists()).toBe(false)
    expect(tabs(w)).toContain('Часть 1')
    expect(tabs(w)).toContain('Часть 2')
  })

  it('сохранённый список скрытых вкладок убирает «Часть 1» и «Часть 2»', async () => {
    localStorage.setItem('grammar_hidden_tabs', JSON.stringify([1, 2]))
    const w = await mountSuspended(GrammarView)
    await flushPromises()
    expect(tabs(w)).not.toContain('Часть 1')
    expect(tabs(w)).not.toContain('Часть 2')
    expect(tabs(w).length).toBeGreaterThan(0)
  })

  it('в режиме редактирования окно «Вкладки» скрывает вкладку и запоминает выбор; последнюю скрыть нельзя', async () => {
    useSiteImagesStore().setEditMode(true)
    const w = await mountSuspended(GrammarView)
    await flushPromises()
    await w.find('.gparts-edit').trigger('click')
    const rows = () => Array.from(document.body.querySelectorAll<HTMLInputElement>('.gte-row input'))
    expect(rows().length).toBe(5)
    const part1 = rows()[3]!
    part1.click()
    await flushPromises()
    expect(JSON.parse(localStorage.getItem('grammar_hidden_tabs') ?? '[]')).toEqual([1])
    expect(tabs(w)).not.toContain('Часть 1')
    // скрываем всё, кроме одной
    for (const r of rows()) if (r.checked && rows().filter(x => x.checked).length > 1) { r.click(); await flushPromises() }
    expect(rows().filter(x => x.checked).length).toBe(1)
    expect(rows().find(x => x.checked)!.disabled).toBe(true)
    expect(tabs(w).length).toBe(1)
  })
})
