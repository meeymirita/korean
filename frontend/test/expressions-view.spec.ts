import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ExpressionsView from '@/views/korean/ExpressionsView.vue'
import { EXPR_GROUPS, needMet } from '@/data/korean/expressions'
import { G } from '@/data/korean/grammar'

// «Выражения»: галочка «только пройденное» включена всегда при открытии, непройденное открывается снятием галочки.
const passed = new Set(G.filter(g => g.st === 'ok').map(g => g.id))
const open = () => mountSuspended(ExpressionsView, { route: '/korean/ref/expressions' })

describe('«Выражения»', () => {
  it('галочка включена, видны только выражения с пройденной грамматикой', async () => {
    sessionStorage.clear()
    const w = await open()
    expect((w.find('.ex-chk input').element as HTMLInputElement).checked).toBe(true)
    const expected = EXPR_GROUPS.flatMap(g => g.items).filter(x => needMet(x, passed)).length
    expect(w.findAll('.ex-group').length).toBeGreaterThan(20)
    expect(Number(w.find('.ex-count').text().match(/^(\d+)/)![1])).toBe(expected)
    expect(w.find('.ex-item.later').exists()).toBe(false)
    expect(w.find('.ex-count').text()).toContain('откроются позже')
    w.unmount()
  })

  it('снятая галочка показывает и то, что впереди, с пометкой темы', async () => {
    sessionStorage.clear()
    const w = await open()
    const before = w.findAll('.ex-item').length
    await w.find('.ex-chk input').setValue(false)
    expect(w.findAll('.ex-item').length).toBeGreaterThan(before)
    const later = w.find('.ex-item.later')
    expect(later.exists()).toBe(true)
    expect(later.find('.ex-need').text()).toContain('впереди:')
    w.unmount()
  })

  it('поиск находит выражение по корейскому и по русскому', async () => {
    sessionStorage.clear()
    const w = await open()
    await w.find('.ex-q').setValue('настроение')
    expect(w.findAll('.ex-group').length).toBe(1)
    expect(w.find('.ex-core').text()).toBe('기분')
    await w.find('.ex-q').setValue('xyz-нет-такого')
    expect(w.find('.ex-none').exists()).toBe(true)
    w.unmount()
  })
})
