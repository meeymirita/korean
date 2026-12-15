import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import KeyboardView from '@/views/korean/KeyboardView.vue'
import { keysOfText } from '@/lib/hangulKeys'

// «Печать на корейском»: перевод под словом, итог раунда с переводами и статистика после раунда.
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>

/** Печатает то, что видно в цели, клавишами; возвращает набранный текст */
async function typeCurrent(w: Wrapper) {
  const text = w.findAll('.target .ch').map(c => c.text()).join('')
  const input = w.find('input.catch')
  for (const { key } of keysOfText(text)) await input.trigger('keydown', { code: key.code, shiftKey: key.shift })
  return text
}

describe('«Печать на корейском»: перевод и статистика', () => {
  it('под словом виден перевод, его можно скрыть и вернуть', async () => {
    localStorage.clear()
    sessionStorage.setItem('ui_kb_level', JSON.stringify('words'))
    const w = await mountSuspended(KeyboardView, { route: '/game/home?game=keyboard' })
    expect(w.find('.tr-ru').text().length).toBeGreaterThan(0)
    await w.find('.tr .link').trigger('click')
    expect(w.find('.tr-ru').exists()).toBe(false)
    expect(w.find('.tr .link').text()).toBe('показать перевод')
    await w.find('.tr .link').trigger('click')
    expect(w.find('.tr-ru').exists()).toBe(true)
    w.unmount()
  })

  it('у букв перевода нет', async () => {
    localStorage.clear()
    sessionStorage.setItem('ui_kb_level', JSON.stringify('letters'))
    const w = await mountSuspended(KeyboardView, { route: '/game/home?game=keyboard' })
    expect(w.find('.tr').exists()).toBe(false)
    w.unmount()
  })

  it('после раунда: итог с переводами, раунд в статистике, а ошибочная клавиша в «где ошибаешься»', async () => {
    localStorage.clear()
    sessionStorage.setItem('ui_kb_level', JSON.stringify('words'))
    const w = await mountSuspended(KeyboardView, { route: '/game/home?game=keyboard' })
    expect(w.find('.stats').text()).toContain('Пока пусто')
    const typed: string[] = []
    // первая ошибка: 5 раз подряд жмём не ту клавишу на первой букве
    const first = keysOfText(w.findAll('.target .ch').map(c => c.text()).join(''))[0]!.key
    const wrong = first.code === 'KeyQ' ? 'KeyW' : 'KeyQ'
    for (let i = 0; i < 5; i++) await w.find('input.catch').trigger('keydown', { code: wrong, shiftKey: false })
    for (let i = 0; i < 8 && !w.find('.res-title').exists(); i++) typed.push(await typeCurrent(w))
    expect(w.find('.res-title').text()).toBe('Готово!')
    const rows = w.findAll('.res-list li')
    expect(rows.length).toBe(8)
    expect(rows.map(r => r.find('.ko').text())).toEqual(typed)
    expect(rows[0]!.classes()).toContain('bad')
    expect(rows[0]!.find('small').text().length).toBeGreaterThan(0)

    const saved = JSON.parse(localStorage.getItem('kb_stats') ?? '{}')
    expect(saved.rounds).toHaveLength(1)
    expect(saved.rounds[0]).toMatchObject({ level: 'words', err: 5 })
    expect(saved.keys[first.code + (first.shift ? '^' : '')].miss).toBe(5)
    expect(w.find('.tiles').exists()).toBe(true)
    expect(w.find('.lv').text()).toContain('Слова')
    w.unmount()
  })

  it('сохранённая статистика читается при открытии', async () => {
    sessionStorage.clear()
    localStorage.setItem('kb_stats', JSON.stringify({ rounds: [{ t: Date.now(), level: 'words', cpm: 120, acc: 97, sec: 40, keys: 80, err: 2 }], keys: { KeyR: { hit: 6, miss: 4 } } }))
    const w = await mountSuspended(KeyboardView, { route: '/game/home?game=keyboard' })
    expect(w.find('.tile b').text()).toBe('120')
    expect(w.find('.hard').text()).toContain('ㄱ · R')
    w.unmount()
  })
})
