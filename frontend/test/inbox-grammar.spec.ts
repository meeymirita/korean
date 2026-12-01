import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import WordsView from '@/views/korean/WordsView.vue'

// «Входящие» → «Грамматика»: картинки с описанием и статусом «новая» / «уже добавлено».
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
const PIC = (id: string, status: string, description = '') => ({ id, name: `${id}.png`, description, status, mime: 'image/png', size: 10, width: 1, height: 1, created: 1 })
let pics = [PIC('a1', 'new', 'Учебник стр. 30'), PIC('a2', 'added')]

beforeEach(() => {
  calls.length = 0
  pics = [PIC('a1', 'new', 'Учебник стр. 30'), PIC('a2', 'added')]
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u)
    calls.push({ url, init })
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
    const patch = url.match(/\/api\/inbox-pics\/(\w+)$/)
    if (patch && init?.method === 'PATCH') return json({ ok: true })
    if (url.endsWith('/api/inbox-pics') && init?.method === 'POST') return json(PIC('n1', String((init.body as FormData).get('status')), String((init.body as FormData).get('description') ?? '')))
    if (url.endsWith('/api/inbox-pics')) return json({ items: pics })
    if (url.includes('/api/inbox-pics/')) return new Response(new Blob(['x']), { status: 200 })
    if (url.includes('/api/materials/format')) return json({ about: '', auth: '', routes: [], example: {} })
    if (url.includes('/api/materials')) return json({ batches: [] })
    if (url.includes('/api/new-words')) return json({ words: [] })
    return json({})
  })
})

async function openTab() {
  const w = await mountSuspended(WordsView, { route: '/korean/words' })
  await w.find('.inbox-btn').trigger('click')
  await flushPromises()
  const chip = w.findAll('.ib-tabs .chip').find(c => c.text().startsWith('Грамматика'))!
  await chip.trigger('click')
  await flushPromises()
  return { w, chip }
}

describe('«Входящие»: вкладка «Грамматика»', () => {
  it('в названии число новых картинок, в списке описание и статус', async () => {
    const { w, chip } = await openTab()
    expect(chip.text()).toBe('Грамматика · 1')
    const cards = w.findAll('.ib-pic')
    expect(cards.length).toBe(2)
    expect(cards[0]!.text()).toContain('Учебник стр. 30')
    expect(cards[0]!.find('.ib-badge').text()).toBe('новая')
    expect(cards[1]!.find('.ib-badge.ok').text()).toBe('уже добавлено')
  })

  it('«Отметить добавленной» уходит на сервер и меняет статус', async () => {
    const { w, chip } = await openTab()
    await w.findAll('.ib-pic')[0]!.find('footer .ib-btn').trigger('click')
    await flushPromises()
    const patch = calls.find(c => c.url.endsWith('/api/inbox-pics/a1') && c.init?.method === 'PATCH')!
    expect(JSON.parse(String(patch.init?.body))).toEqual({ status: 'added' })
    expect(chip.text()).toBe('Грамматика')
    expect(w.findAll('.ib-pic')[0]!.find('.ib-badge.ok').exists()).toBe(true)
  })

  it('загрузка: файл уходит с описанием и выбранным статусом (по умолчанию «уже добавлено»)', async () => {
    const { w } = await openTab()
    const input = w.find('input[type=file]')
    const file = new File([new Uint8Array([1, 2, 3])], 'p.png', { type: 'image/png' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await w.find('.ib-area').setValue('Страница про -고')
    const send = w.findAll('.ib-drop .ib-btn').find(b => b.text() === 'Отправить')!
    await send.trigger('click')
    await flushPromises()
    const post = calls.find(c => c.url.endsWith('/api/inbox-pics') && c.init?.method === 'POST')!
    const form = post.init!.body as FormData
    expect(form.get('description')).toBe('Страница про -고')
    expect(form.get('status')).toBe('added')
    expect((post.init!.headers as Record<string, string>).Authorization).toBe('Bearer токен')
    expect(w.findAll('.ib-pic').length).toBe(3)
  })

  it('не картинку не принимает', async () => {
    const { w } = await openTab()
    const input = w.find('input[type=file]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'a.pdf', { type: 'application/pdf' })], configurable: true })
    await input.trigger('change')
    expect(w.findAll('.ib-drop .ib-btn').find(b => b.text() === 'Отправить')!.attributes('disabled')).toBeDefined()
  })
})
