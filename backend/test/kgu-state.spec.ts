import { describe, expect, it } from 'vitest'
import { cleanKgu, KGU_KEEP, KguStateService } from '../src/kgu/kgu-state.service'

// Отметки и история учебника: сервер проверяет форму, хранит и отдаёт то же.
const AT = 1_780_000_000_000

describe('учебник: отметки и история', () => {
  it('принимает пройденные темы и попытки, лишние поля отбрасывает', () => {
    const s = cleanKgu({ done: { 'u15-1': AT }, history: [{ at: AT, id: 'u15-1', right: 7, total: 8, junk: 1 }], extra: 1 })
    expect(s).toEqual({ done: { 'u15-1': AT }, history: [{ at: AT, id: 'u15-1', right: 7, total: 8 }] })
  })

  it('неверный id, больше верных чем заданий и не те типы отклоняются', () => {
    expect(() => cleanKgu({ done: { '../x': AT }, history: [] })).toThrow()
    expect(() => cleanKgu({ done: {}, history: [{ at: AT, id: 'u1-1', right: 9, total: 8 }] })).toThrow()
    expect(() => cleanKgu({ done: [], history: [] })).toThrow()
    expect(() => cleanKgu(null)).toThrow()
  })

  it('держит только последние KGU_KEEP попыток', () => {
    const history = Array.from({ length: KGU_KEEP + 20 }, (_, i) => ({ at: AT + i, id: 'u1-1', right: 1, total: 1 }))
    const s = cleanKgu({ done: {}, history })
    expect(s.history).toHaveLength(KGU_KEEP)
    expect(s.history[0]!.at).toBe(AT + 20)
  })

  it('сохраняется и читается; пусто и битое дают пустое состояние', async () => {
    const mem = new Map<string, string>()
    const db = { getMeta: async (k: string) => mem.get(k) ?? null, setMeta: async (k: string, v: string) => void mem.set(k, v) }
    const svc = new KguStateService(db as never)
    expect(await svc.get()).toEqual({ done: {}, history: [] })
    await svc.set({ done: { 'azov-1': AT }, history: [] })
    expect((await svc.get()).done).toEqual({ 'azov-1': AT })
    mem.set('kgu_v1', '{oops')
    expect(await svc.get()).toEqual({ done: {}, history: [] })
  })
})
