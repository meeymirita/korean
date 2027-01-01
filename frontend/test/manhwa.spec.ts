import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import StoryRussian from '@/views/korean/StoryRussian.vue'
import StoryCheck from '@/views/korean/StoryCheck.vue'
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
    if (url === '/api/manhwa/_stories/catalog') return Response.json({ stories: [
      { slug: 'demo', series: 'Тайны Сеула', title: 'История', questions: ['Где?'], pages: 5 },
      { slug: 'spring', series: 'Любовь в Сеуле', title: 'Весна', questions: [], pages: 30 },
    ] })
    if (url === '/api/manhwa/_stories/demo') return Response.json({ html: '<section id="p1">Улика</section>' })
    if (url === '/api/manhwa/_stories/demo-ru') return Response.json({
      scenes: [{ title: 'Встреча', text: 'Утром <b>пошёл дождь</b>.', hint: '비 — дождь' }],
      ending: ['Нашли ключ.'],
    })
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

  it('фильтрует истории, помнит выбор и сбрасывает отсутствующую серию', async () => {
    const shelf = async () => {
      const w = await mountSuspended(StoryShelf, { route: '/korean/manhwa?tab=stories' })
      await flushPromises()
      return w
    }
    localStorage.setItem('manhwa_stories_series', 'Архив')
    const w = await shelf()
    expect(w.findAll('.story')).toHaveLength(2)
    const buttons = w.findAll('.genres button')
    expect(buttons.map(b => b.text())).toEqual(['Все 2', 'Детективы 1', 'Романтика и драма 1'])
    await buttons[2]!.trigger('click')
    expect(buttons[2]!.attributes('aria-pressed')).toBe('true')
    expect(w.findAll('.story h2').map(el => el.text())).toEqual(['Весна'])
    w.unmount()
    const again = await shelf()
    expect(again.findAll('.story h2').map(el => el.text())).toEqual(['Весна'])
    await again.findAll('.genres button')[1]!.trigger('click')
    expect(again.findAll('.story h2').map(el => el.text())).toEqual(['История'])
    await again.findAll('.genres button')[0]!.trigger('click')
    expect(again.findAll('.story')).toHaveLength(2)
    expect(calls.filter(url => url.includes('_stories/') && !url.endsWith('catalog'))).toEqual([])
    again.unmount()
  })

  it('по прямой ссылке показывает текст без скачивания каталога и полной книги', async () => {
    const slow = fetch
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) !== '/api/manhwa/_stories/reader/demo-fast') return slow(input, init)
      return Response.json({ story: { slug: 'demo', series: 'Тест', title: 'Быстрая книга', pages: 5, questions: [] }, html: '<section id="p1">Завязка</section>' })
    })
    const w = await mountSuspended(StoryShelf, { route: '/korean/story?id=demo' })
    await flushPromises()
    expect(w.get('h1').text()).toBe('Быстрая книга')
    expect(w.get('iframe').attributes('srcdoc')).toContain('Завязка')
    expect(calls.filter(c => c.includes('_stories/'))).toEqual(['GET /api/manhwa/_stories/demo-ru'])
    w.unmount()
  })

  it('при сбое не начинает загружать полную книгу и повторяет запрос по кнопке', async () => {
    const request = vi.fn(async () => new Response('', { status: 503 }))
    vi.stubGlobal('fetch', request)
    const w = await mountSuspended(StoryShelf, { route: '/korean/story?id=demo' })
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(1)
    await w.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(request).toHaveBeenCalledTimes(2)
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

  it('заранее загружает русский текст, не исполняет разметку и скрывает финал', async () => {
    const w = await mountSuspended(StoryShelf, { route: '/korean/story?id=demo' })
    await flushPromises()
    const path = 'GET /api/manhwa/_stories/demo-ru'
    expect(calls.filter(c => c === path)).toHaveLength(1)
    expect(w.get('.read-ru').text()).toBe('Читать')
    await w.get('.read-ru').trigger('click')
    await flushPromises()
    const dialog = document.querySelector<HTMLDialogElement>('dialog[aria-labelledby="ru-title"]')!
    expect(dialog.open).toBe(true)
    expect(dialog.querySelector('section p')?.textContent).toContain('<b>пошёл дождь</b>')
    expect(dialog.querySelector('.words')?.textContent).toContain('дождь')
    const ending = dialog.querySelector('details.ending')!
    expect(ending.hasAttribute('open')).toBe(false)
    expect(ending.textContent).toContain('Нашли ключ')
    dialog.close()
    await w.get('.read-ru').trigger('click')
    expect(calls.filter(c => c === path)).toHaveLength(1)
    w.unmount()
  })

  it('показывает ответ читателя и скрывает ключ до раскрытия', async () => {
    const w = await mountSuspended(StoryCheck, { props: {
      page: 4,
      fields: () => [{ page: 4, id: 'q1', question: 'Когда?', answer: 'Сегодня' }],
      fetchCheck: async () => ({
        scenes: [{ title: 'Встреча', hint: '오늘 — сегодня', text: 'Сегодня.' }],
        ending: ['Финал'], answers: { q1: 'Сегодня вечером' },
      }),
    } })
    await w.get('button').trigger('click')
    await flushPromises()
    const dialog = document.querySelector('dialog[aria-label="Самопроверка"]')!
    const response = dialog.querySelector('textarea')!
    expect(response.value).toBe('Сегодня')
    response.value = 'Завтра'
    response.dispatchEvent(new Event('input'))
    expect(w.emitted('answer')?.[0]).toEqual(['q1', 'Завтра'])
    dialog.querySelector<HTMLButtonElement>('[role="combobox"]')!.click()
    await flushPromises()
    expect(dialog.querySelectorAll('[role="option"]')).toHaveLength(2)
    expect(dialog.querySelector('details')?.open).toBe(false)
    expect(dialog.querySelector('details')?.textContent).toContain('Сегодня вечером')
    expect(dialog.textContent).not.toContain('Финал')
    w.unmount()
  })

  it('листает сцены на двух языках отдельно от заданий и открывает финал только по запросу', async () => {
    const w = await mountSuspended(StoryRussian, { props: {
      page: 5, pages: 7, series: 'Истории', title: 'Книга',
      picture: () => '',
      koreanScene: n => ({ title: '제목', text: '본문 ' + n }),
      fetchBook: async () => ({
        scenes: [4, 5, 6].map(n => ({ title: 'Глава', text: 'Текст ' + n, hint: '비 — дождь' })),
        ending: ['Финал'],
      }),
    } })
    await w.get('.read-ru').trigger('click')
    await flushPromises()
    const dialog = document.querySelector<HTMLDialogElement>('dialog[aria-labelledby="ru-title"]')!
    const body = () => dialog.querySelector('section p')?.textContent
    expect(body()).toBe('Текст 5')
    expect(dialog.querySelector('.ending')).toBeNull()
    const divider = dialog.querySelector<HTMLElement>('[role="separator"]')!
    const adjust = async (key: string) => {
      divider.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
      await flushPromises()
      return divider.getAttribute('aria-valuenow')
    }
    expect(await adjust('ArrowLeft')).toBe('52')
    expect(await adjust('ArrowRight')).toBe('55')
    expect(await adjust('End')).toBe('78')
    expect(await adjust('Home')).toBe('35')
    expect(localStorage.getItem('manhwa_stories_reading_split')).toBe('35')
    expect(body()).toBe('Текст 5')
    divider.dispatchEvent(new MouseEvent('dblclick'))
    await flushPromises()
    expect(divider.getAttribute('aria-valuenow')).toBe('55')
    const size = dialog.querySelector<HTMLInputElement>('input[aria-label="Размер текста"]')!
    size.value = '34'
    size.dispatchEvent(new Event('input'))
    size.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await flushPromises()
    expect(body()).toBe('Текст 5')
    expect(dialog.style.getPropertyValue('--story-size')).toBe('34px')
    expect(localStorage.getItem('manhwa_stories_font_size')).toBe('34')
    dialog.querySelector<HTMLButtonElement>('nav button[lang="ko"]')!.click()
    await flushPromises()
    expect(body()).toBe('본문 5')
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    await flushPromises()
    expect(body()).toBe('본문 6')
    expect(dialog.querySelector<HTMLDetailsElement>('.ending')?.open).toBe(false)
    dialog.querySelector<HTMLButtonElement>('.strip button')!.click()
    await flushPromises()
    expect(body()).toBe('본문 4')
    dialog.close()
    await w.get('.read-ru').trigger('click')
    expect(body()).toBe('본문 5')
    expect(size.value).toBe('34')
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
