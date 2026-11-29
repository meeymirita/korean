import { describe, expect, it, vi } from 'vitest'
import { DictGuard } from '../src/dict/dict.guard.service'

const make = (rows: { t: bigint; type: string; info: string }[] = []) => {
  const log = vi.fn(async () => undefined)
  const findMany = vi.fn(async () => rows)
  const guard = new DictGuard({ orm: async () => ({ event: { findMany } }) } as never, { log } as never)
  return { guard, log, findMany }
}

describe('журнал защиты словаря от сбора', () => {
  it('пишет срабатывание в журнал событий с адресом, путём и началом User-Agent', async () => {
    const { guard, log } = make()
    expect(await guard.record({ kind: 'trap', ip: '203.0.113.5', path: '/dict/full-list', ua: 'curl/8.4.0' })).toBe(true)
    expect(log).toHaveBeenCalledWith('scrape_trap', '203.0.113.5 /dict/full-list · curl/8.4.0', '203.0.113.5')
  })

  it('чужие виды и пустой адрес отбрасывает, одно и то же не чаще раза в 10 минут', async () => {
    const { guard, log } = make()
    expect(await guard.record({ kind: 'evil', ip: '1.1.1.1' })).toBe(false)
    expect(await guard.record({ kind: 'decoy', ip: '' })).toBe(false)
    expect(await guard.record({ kind: 'decoy' })).toBe(false)
    expect(await guard.record({ kind: 'decoy', ip: '1.1.1.1' }, 1_000_000)).toBe(true)
    expect(await guard.record({ kind: 'decoy', ip: '1.1.1.1' }, 1_000_000 + 5 * 60_000)).toBe(false)
    expect(await guard.record({ kind: 'trap', ip: '1.1.1.1' }, 1_000_000 + 5 * 60_000)).toBe(true)
    expect(await guard.record({ kind: 'decoy', ip: '1.1.1.1' }, 1_000_000 + 11 * 60_000)).toBe(true)
    expect(log).toHaveBeenCalledTimes(3)
  })

  it('итоги: по видам число срабатываний и разных адресов, последние события', async () => {
    const t = BigInt(Date.now())
    const { guard } = make([
      { t, type: 'scrape_decoy', info: '1.1.1.1 /dict/a' },
      { t, type: 'scrape_decoy', info: '1.1.1.1 /dict/b' },
      { t, type: 'scrape_decoy', info: '2.2.2.2 /dict/c' },
      { t, type: 'scrape_trap', info: '3.3.3.3 /dict/full-list' },
    ])
    const s = await guard.summary(7)
    expect(s.kinds.decoy).toEqual({ events: 3, addresses: 2 })
    expect(s.kinds.trap).toEqual({ events: 1, addresses: 1 })
    expect(s.kinds.block).toEqual({ events: 0, addresses: 0 })
    expect(s.recent).toHaveLength(4)
  })
})
