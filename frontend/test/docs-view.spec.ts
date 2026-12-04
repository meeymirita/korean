import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DocsView from '@/views/korean/DocsView.vue'

// «Документация»: меню по группам, файл в HTML, переход по внутренней ссылке, поиск и оглавление.
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), {
        get: (t, k, r) => (k === 'unlocked' ? true : k === 'role' ? 'owner' : k === 'bearer' ? 'токен' : Reflect.get(t, k, r)),
      }),
  }
})

const calls: string[] = []
/** Переход по адресу идёт через роутер асинхронно: ждём, пока он отработает и файл загрузится. */
const settle = async () => {
  await flushPromises()
  await new Promise(r => setTimeout(r, 60))
  await flushPromises()
}
const MENU = {
  order: ['О проекте', 'Сервер'],
  docs: [
    { id: 'README', title: 'Платформа', group: 'О проекте', headings: [{ level: 2, id: 'zapusk', text: 'Запуск' }] },
    { id: 'server', title: 'Сервер', group: 'Сервер', headings: [] },
  ],
}
const DOCS: Record<string, unknown> = {
  README: { ...MENU.docs[0], html: '<h1 id="x">Платформа</h1><p>Смотри <a href="?doc=server" data-doc="server" data-anchor="">сервер</a>.</p><h2 id="zapusk">Запуск</h2>' },
  server: { ...MENU.docs[1], html: '<h1 id="s">Сервер про API</h1>' },
}

beforeEach(() => {
  calls.length = 0
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', async (u: RequestInfo | URL) => {
    const url = String(u)
    calls.push(url)
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
    if (url.includes('/api/docs-site/search')) return json({ results: [{ id: 'server', title: 'Сервер', group: 'Сервер', snippet: '…про API…', hits: 3 }] })
    const m = /\/api\/docs-site\/doc\?id=([^&]+)/.exec(url)
    if (m) return DOCS[decodeURIComponent(m[1]!)] ? json(DOCS[decodeURIComponent(m[1]!)]) : json({ error: 'not found' }, 404)
    if (url.endsWith('/api/docs-site')) return json(MENU)
    return json({})
  })
})

describe('страница «Документация»', () => {
  it('показывает меню по группам, первый файл и оглавление', async () => {
    const w = await mountSuspended(DocsView, { route: '/korean/docs' })
    await flushPromises()
    expect(w.findAll('.docs-groups h3').map(h => h.text())).toEqual(['О проекте', 'Сервер'])
    expect(w.find('.docs-item.on').text()).toBe('Платформа')
    expect(w.find('.docs-body h1').text()).toBe('Платформа')
    expect(w.find('.docs-toc').text()).toContain('Запуск')
    expect(calls.some(c => c.includes('doc?id=README'))).toBe(true)
  })

  it('внутренняя ссылка открывает другой файл, нажатие в меню тоже', async () => {
    const w = await mountSuspended(DocsView, { route: '/korean/docs' })
    await flushPromises()
    await w.find('.docs-body a[data-doc]').trigger('click')
    await settle()
    expect(calls.some(c => c.includes('doc?id=server'))).toBe(true)
    expect(w.find('.docs-body h1').text()).toBe('Сервер про API')
    expect(w.find('.docs-item.on').text()).toBe('Сервер')
  })

  it('поиск показывает совпадения с фрагментом, нажатие открывает файл', async () => {
    const w = await mountSuspended(DocsView, { route: '/korean/docs' })
    await flushPromises()
    await w.find('.docs-menu input').setValue('API')
    await new Promise(r => setTimeout(r, 400)) // поиск начинается через 250 мс после последней буквы
    await flushPromises()
    const hit = w.find('.docs-hit')
    expect(hit.text()).toContain('про API')
    expect(calls.some(c => c.includes('/search?q=API'))).toBe(true)
    await hit.trigger('click')
    await settle()
    expect(w.find('.docs-body h1').text()).toBe('Сервер про API')
    expect(w.find('.docs-hit').exists()).toBe(false)
  })
})
