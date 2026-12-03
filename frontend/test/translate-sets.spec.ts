import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TranslateSetsView from '@/views/korean/TranslateSetsView.vue'

// «Перевод по грамматикам»: набор «в работе» → «Выполнено» (ждёт проверки) → «Для Claude» (токен и просьба с номером набора).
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

const calls: { url: string; init?: RequestInit }[] = []
let status: 'work' | 'done' | 'checked' = 'work'
const SET = () => ({ id: 'ff0efa6b', status, created: 1, reviewed: null, score: null, items: [{ no: 1, id: 's1', ru: 'Пью кофе или чай.', g: 'ina', l: 1 }], mistakes: [] })
let copied = ''
let many = false

beforeEach(() => {
  calls.length = 0
  status = 'work'
  copied = ''
  many = false
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: async (t: string) => void (copied = t) } })
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u)
    calls.push({ url, init })
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200 })
    if (url.endsWith('/api/translation-sets/ff0efa6b') && init?.method === 'PATCH') {
      status = JSON.parse(String(init.body)).status
      return json(SET())
    }
    if (url.endsWith('/api/translation-sets/ff0efa6b')) return json(SET())
    if (url.endsWith('/api/translation-sets/pool')) return json({ grammars: [{ id: 'ina', ko: '(이)나', ru: 'или', levels: { 1: { n: 3, test: 0, taken: 1 }, 2: { n: 0, test: 0, taken: 0 }, 3: { n: 0, test: 0, taken: 0 }, 4: { n: 0, test: 0, taken: 0 } } }] })
    if (url.includes('/api/translation-sets/random')) return json({ items: Array.from({ length: 15 }, (_, i) => ({ id: `r${i}`, ru: `Случайное ${i}.`, g: i % 2 ? 'ina' : 'eun', l: 1 + (i % 4) })) })
    if (url.includes('/api/translation-sets/pool/sentences'))
      return json({ items: [
        { id: 'a', ru: 'Взятое.', words: 3, extra: [], test: false, taken: { set: 'ff0efa6b', no: 1 } },
        { id: 'b', ru: 'Первое свободное.', words: 3, extra: [], test: false, taken: null },
        { id: 'c', ru: 'Второе свободное.', words: 3, extra: [], test: false, taken: null },
        ...(many ? Array.from({ length: 40 }, (_, i) => ({ id: `m${i}`, ru: `Ещё ${i}.`, words: 3, extra: [], test: false, taken: null })) : []),
      ] })
    if (url.endsWith('/api/translation-sets/stats')) return json({ rows: [] })
    if (url.endsWith('/api/translation-sets')) return json({ sets: [{ id: 'ff0efa6b', status, created: 1, reviewed: null, score: null, count: 1, mistakes: 0 }] })
    if (url.endsWith('/api/new-words/token')) return json({ token: 'tok123', expires: Date.now() + 3600000, write: true })
    return json({})
  })
})

async function openSet() {
  const w = await mountSuspended(TranslateSetsView, { route: '/korean/translate-sets?tab=sets' })
  await flushPromises()
  await w.find('.trs-sets .trs-g').trigger('click')
  await flushPromises()
  return w
}
const btn = (w: Awaited<ReturnType<typeof openSet>>, name: string) => w.findAll('.trs-bar .chip').find(b => b.text() === name)

describe('наборы перевода: выполнено и проверка Claude', () => {
  it('«Выполнено» переводит набор в «ждёт проверки», «Вернуть в работу» возвращает', async () => {
    const w = await openSet()
    expect(w.find('.trs-state').text()).toBe('в работе')
    await btn(w, 'Выполнено')!.trigger('click')
    await flushPromises()
    const patch = calls.find(c => c.init?.method === 'PATCH')!
    expect(JSON.parse(String(patch.init!.body))).toEqual({ status: 'done' })
    expect(w.find('.trs-state').text()).toBe('ждёт проверки')
    expect(btn(w, 'Выполнено')).toBeUndefined()
    await btn(w, 'Вернуть в работу')!.trigger('click')
    await flushPromises()
    expect(w.find('.trs-state').text()).toBe('в работе')
  })

  it('«Для Claude» копирует токен и просьбу с номером набора и адресом проверки', async () => {
    const w = await openSet()
    await btn(w, 'Для Claude')!.trigger('click')
    await flushPromises()
    expect(calls.some(c => c.url.endsWith('/api/new-words/token') && JSON.parse(String(c.init?.body)).write === true)).toBe(true)
    expect(copied).toContain('tok123')
    expect(copied).toContain('ff0efa6b')
    expect(copied).toContain('/api/translation-sets/ff0efa6b/key')
    expect(copied).toContain('/api/translation-sets/ff0efa6b/review')
    expect(copied).not.toMatch(/сам[аи]? (перевел|написал)/)
  })

  it('после «Для Claude» на странице видны токен и просьба, их можно скопировать по отдельности и отозвать токен', async () => {
    const w = await openSet()
    await btn(w, 'Для Claude')!.trigger('click')
    await flushPromises()
    const box = w.find('.trs-ask-box')
    expect(box.exists()).toBe(true)
    expect((box.find('.trs-tok input').element as HTMLInputElement).value).toBe('tok123')
    expect((box.find('textarea').element as HTMLTextAreaElement).value).toContain('ff0efa6b')
    copied = ''
    await box.find('.trs-tok .chip').trigger('click')
    await flushPromises()
    expect(copied).toBe('tok123')
    await box.findAll('.chip').find(b => b.text() === 'Скопировать просьбу')!.trigger('click')
    await flushPromises()
    expect(copied).toContain('/review')
    await box.findAll('.chip').find(b => b.text() === 'Отозвать токен')!.trigger('click')
    await flushPromises()
    expect(calls.some(c => c.url.endsWith('/api/new-words/token') && c.init?.method === 'DELETE')).toBe(true)
    expect(w.find('.trs-ask-box').exists()).toBe(false)
  })

  it('вкладка «Как это работает» объясняет кнопку «Для Claude», токен и куда приходит результат', async () => {
    const w = await mountSuspended(TranslateSetsView, { route: '/korean/translate-sets?tab=help' })
    await flushPromises()
    const text = w.find('.trs-help').text()
    for (const part of ['Для Claude', 'токен', 'Отозвать токен', 'Куда приходит результат', 'Статистика', 'Выполнено']) expect(text, part).toContain(part)
  })

  it('взятые предложения стоят ниже, помечены и всё равно выбираются; у уровня счётчик «взято»', async () => {
    const w = await mountSuspended(TranslateSetsView, { route: '/korean/translate-sets?tab=pick' })
    await flushPromises()
    await w.find('.trs-gl .trs-g').trigger('click')
    await flushPromises()
    expect(w.find('.trs-lv.on small').text()).toContain('взято 1')
    const rows = w.findAll('.trs-list li')
    expect(rows.map(r => r.find('.trs-ru').text())).toEqual(['Первое свободное.', 'Второе свободное.', 'Взятое.'])
    expect(rows[2].find('.trs-tag.taken').text()).toContain('ff0efa6b')
    await rows[2].find('input').setValue(true)
    expect(w.findAll('.trs-list li')[2].classes()).toContain('on')
  })

  it('длинный список листается страницами по 20 (одна пагинация снизу), «Случайный набор» берёт 15 из всего пула', async () => {
    many = true
    const w = await mountSuspended(TranslateSetsView, { route: '/korean/translate-sets?tab=pick' })
    await flushPromises()
    await w.find('.trs-gl .trs-g').trigger('click')
    await flushPromises()
    expect(w.findAll('.trs-list li')).toHaveLength(20)
    expect(w.find('.trs-pager').exists()).toBe(true)
    await w.findAll('.trs-pager .chip').find(b => b.text() === '3')!.trigger('click')
    expect(w.findAll('.trs-list li')).toHaveLength(3)
    expect(w.findAll('.trs-pager')).toHaveLength(1) // пагинация одна, снизу
    await w.find('.trs-rand').trigger('click')
    await flushPromises()
    expect(calls.some(c => c.url.includes('/api/translation-sets/random?count=15'))).toBe(true)
    expect(document.body.textContent).toContain('Выбрано: 15') // корзина вынесена в body
  })

  it('у проверенного набора кнопок «Выполнено» и «Для Claude» нет', async () => {
    status = 'checked'
    const w = await openSet()
    expect(btn(w, 'Выполнено')).toBeUndefined()
    expect(btn(w, 'Для Claude')).toBeUndefined()
  })
})
