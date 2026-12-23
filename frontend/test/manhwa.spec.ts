import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import StoryShelf from '@/views/korean/StoryShelf.vue'
import ManhwaView from '@/views/korean/ManhwaView.vue'

// Манхва: полка книг, список глав открытой книги, отметки «прочитано» и пустая полка без папки на Диске.
vi.mock('@/stores/progress', async original => {
  const real = await original<typeof import('@/stores/progress')>()
  const over: Record<string, () => unknown> = { unlocked: () => true, isGuest: () => false, bearer: () => 'токен' }
  return {
    ...real,
    useProgressStore: (...a: Parameters<typeof real.useProgressStore>) =>
      new Proxy(real.useProgressStore(...a), { get: (t, k, r) => (typeof k === 'string' && over[k] ? over[k]() : Reflect.get(t, k, r)) }),
  }
})

const page = (u: string) => ({ u, w: 800, h: 1200 })
const BOOKS = [
  { slug: 'love-quest', title: 'Love Quest', chapters: [1, 2, 3], cover: null },
  { slug: 'blue-sky', title: 'Blue Sky', chapters: [1], cover: null },
]
const CHAPTERS = [1, 2, 3].map(n => ({ n, pages: [page(`/p/${n}-1.jpg`), page(`/p/${n}-2.jpg`)] }))
let shelfEmpty = false
const calls: string[] = []

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  shelfEmpty = false
  calls.length = 0
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    if (url === '/api/manhwa/_stories/catalog') return Response.json({ stories: [{ slug: 'demo', title: 'История', questions: ['Где?'], pages: 5 }] })
    if (url === '/api/manhwa/_stories/demo') return Response.json({ html: '<section id="p1">Улика</section>' })
    if (url === '/api/manhwa') return new Response(JSON.stringify({ books: shelfEmpty ? [] : BOOKS }))
    if (url === '/api/manhwa/love-quest') return new Response(JSON.stringify({ chapters: CHAPTERS }))
    if (url.startsWith('/api/manhwa/_state') || url.startsWith('/api/manhwa/_prefs')) return new Response('{}')
    return new Response('{}', { status: 404 })
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('ManhwaView', () => {
  it('показывает карточку истории без загрузки её текста', async () => {
    const w = await mountSuspended(ManhwaView, { route: '/korean/manhwa?tab=stories' })
    await flushPromises()
    expect(w.get('.story').text()).toContain('История')
    expect(w.get('.story').attributes('href')).toContain('/korean/story?id=demo')
    expect(calls).not.toContain('GET /api/manhwa/_stories/demo')
    w.unmount()
  })

  it('открывает историю без скриптов и меняет ширину с клавиатуры', async () => {
    const w = await mountSuspended(StoryShelf, { route: '/korean/story?id=demo' })
    await flushPromises()
    expect(w.get('iframe').attributes('sandbox')).toBe('allow-same-origin')
    expect(w.get('aside').text()).toContain('Где?')
    const handle = w.get('[role="separator"]')
    await handle.trigger('keydown', { key: 'ArrowRight' })
    expect(handle.attributes('aria-valuenow')).toBe('65')
    await handle.trigger('keydown', { key: 'Home' })
    expect(handle.attributes('aria-valuenow')).toBe('35')
    w.unmount()
  })

  it('полка: книги с числом глав, поиск по названию', async () => {
    const w = await mountSuspended(ManhwaView, { route: '/korean/manhwa' })
    await flushPromises()
    const books = w.findAll('.shelf .book')
    expect(books).toHaveLength(2)
    expect(w.text()).toContain('Love Quest')
    expect(w.text()).toContain('3 глав')
    await w.find('.tools input').setValue('blue')
    expect(w.findAll('.shelf .book')).toHaveLength(1)
    expect(w.find('.shelf .book').text()).toContain('Blue Sky')
    await w.find('.tools input').setValue('нет такой')
    expect(w.find('.note').text()).toContain('Ничего не найдено')
    w.unmount()
  })

  it('пустая полка подсказывает, куда класть главы', async () => {
    shelfEmpty = true
    const w = await mountSuspended(ManhwaView, { route: '/korean/manhwa' })
    await flushPromises()
    expect(w.find('.note').text()).toContain('korean_manhwa')
    expect(w.find('.shelf').exists()).toBe(false)
    w.unmount()
  })

  it('открытая книга: карточки глав, главы загружаются отдельным запросом', async () => {
    const w = await mountSuspended(ManhwaView, { route: '/korean/manhwa?b=love-quest' })
    await flushPromises()
    expect(calls).toContain('GET /api/manhwa/love-quest')
    const cards = w.findAll('.grid .card')
    expect(cards).toHaveLength(3)
    expect(cards[0]!.text()).toContain('Глава 1')
    expect(cards[0]!.text()).toContain('2 стр.')
    expect(w.find('.hero-text h2').text()).toBe('Love Quest')
    expect(w.find('.hero-text p').text()).toContain('3 глав · прочитано 0')
    w.unmount()
  })
})
