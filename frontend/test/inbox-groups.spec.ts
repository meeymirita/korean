import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'

// «Входящие»: записи по месяцам и неделям, сворачивание, «отметить всё за неделю / месяц».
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

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime()
// ноябрь: две записи на неделе 23–29, одна на 16–22; октябрь: одна
const WORDS = [
  { id: 'a', ko: '스물', reading: '', ru: 'двадцать', example: '', note: '', status: 'new', created: at(2026, 11, 28) },
  { id: 'b', ko: '서른', reading: '', ru: 'тридцать', example: '', note: '', status: 'new', created: at(2026, 11, 26) },
  { id: 'c', ko: '마흔', reading: '', ru: 'сорок', example: '', note: '', status: 'new', created: at(2026, 11, 18) },
  { id: 'd', ko: '쉰', reading: '', ru: 'пятьдесят', example: '', note: '', status: 'done', created: at(2026, 10, 14) },
]
const calls: { url: string; init?: RequestInit }[] = []

beforeEach(() => {
  calls.length = 0
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u)
    calls.push({ url, init })
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 })
    const m = /\/api\/new-words\/(\w)$/.exec(url)
    if (m && init?.method === 'PATCH') return json({ ...WORDS.find(w => w.id === m[1])!, status: JSON.parse(String(init.body)).status })
    if (url.includes('/api/materials')) return json({ batches: [] })
    if (url.includes('/api/new-words')) return json({ words: WORDS })
    return json({})
  })
})

async function open() {
  const w = await mountSuspended(WordsView, { route: '/korean/words' })
  await w.find('.inbox-btn').trigger('click')
  await flushPromises()
  return w
}

describe('«Входящие»: группы по месяцам и неделям', () => {
  it('самый новый месяц и неделя раскрыты, остальное свёрнуто, в заголовках число новых', async () => {
    const w = await open()
    expect(w.findAll('.ig-month').map(m => m.attributes('data-month'))).toEqual(['2026-11', '2026-10'])
    expect(w.findAll('.ig-week').map(x => x.attributes('data-week'))).toEqual(['2026-11-23', '2026-11-16'])
    expect(w.findAll('.ib-card').map(c => c.find('.ko').text())).toEqual(['스물', '서른'])
    expect(w.find('.ig-month .ig-count').text()).toBe('3 · новых 3')
    expect(w.findAll('.ig-month')[1]!.find('.ig-count').text()).toBe('1')
  })

  it('в названиях вкладок только новое: 3 слова из 4, разобранное не считается', async () => {
    const w = await open()
    const chips = w.findAll('.ib-tabs .chip').map(c => c.text())
    expect(chips[0]).toBe('Слова · 3')
    expect(chips[1]).toBe('Предложения')
    expect(chips[2]).toBe('Материалы')
    await w.findAll('.ig-week')[0]!.find('.ig-btn').trigger('click')
    await flushPromises()
    expect(w.findAll('.ib-tabs .chip')[0]!.text()).toBe('Слова · 1')
  })

  it('неделю и месяц можно раскрыть и свернуть', async () => {
    const w = await open()
    await w.findAll('.ig-week')[1]!.find('.ig-toggle').trigger('click')
    expect(w.findAll('.ib-card').map(c => c.find('.ko').text())).toEqual(['스물', '서른', '마흔'])
    await w.findAll('.ig-month')[1]!.find('.ig-toggle').trigger('click')
    expect(w.findAll('.ig-month')[1]!.findAll('.ig-week').length).toBe(1)
    await w.findAll('.ig-month')[0]!.find('.ig-toggle').trigger('click')
    expect(w.findAll('.ig-month')[0]!.findAll('.ig-week').length).toBe(0)
  })

  it('«Отметить всё за неделю» отмечает только новые записи этой недели', async () => {
    const w = await open()
    const btn = w.findAll('.ig-week')[0]!.find('.ig-btn')
    expect(btn.text()).toBe('Отметить всё за неделю')
    await btn.trigger('click')
    await flushPromises()
    const patched = calls.filter(c => c.init?.method === 'PATCH').map(c => [c.url.slice(-1), JSON.parse(String(c.init?.body)).status])
    expect(patched).toEqual([['a', 'done'], ['b', 'done']])
    expect(w.findAll('.ig-week')[0]!.find('.ig-btn').text()).toBe('Вернуть всё за неделю в новые')
  })

  it('«Отметить всё за месяц» отмечает все новые записи месяца', async () => {
    const w = await open()
    await w.findAll('.ig-month')[0]!.find('.ig-h .ig-btn').trigger('click')
    await flushPromises()
    expect(calls.filter(c => c.init?.method === 'PATCH').map(c => c.url.slice(-1))).toEqual(['a', 'b', 'c'])
  })
})
