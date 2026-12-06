import { describe, expect, it, vi } from 'vitest'
import { CacheService } from '../src/cache/cache.service'
import type { Db } from '../src/db/db.service'
import { ProgressService } from '../src/progress/progress.service'

vi.mock('../src/images/images.service', () => ({ pruneImages: async () => undefined }))

/** Подменяем только то, что идёт в базу: сами выборки (`*Load`), транзакцию и запись `updated`. Кэш настоящий (в памяти процесса). */
function make() {
  const db = { tx: async (fn: () => Promise<void>) => fn(), setMeta: async () => undefined } as unknown as Db
  const service = new ProgressService(db, new CacheService())
  const calls = { read: 0, report: 0, clock: 0, weeks: 0, series: 0 }
  const priv = service as unknown as Record<string, unknown>
  priv.readLoad = async () => ({ n: ++calls.read })
  priv.reportLoad = async (days: number) => ({ days, n: ++calls.report })
  priv.clockLoad = async (days: number) => ({ days, n: ++calls.clock })
  priv.weekCompareLoad = async () => ({ n: ++calls.weeks })
  priv.seriesLoad = async () => ({ n: ++calls.series })
  return { service, calls }
}

describe('progress read cache', () => {
  it('serves repeated reads from the cache', async () => {
    const { service, calls } = make()
    expect(await service.read()).toEqual({ n: 1 })
    expect(await service.read()).toEqual({ n: 1 })
    expect(await service.report(30)).toEqual({ days: 30, n: 1 })
    expect(await service.report(30)).toEqual({ days: 30, n: 1 })
    await service.clock(90)
    await service.clock(90)
    await service.weekCompare()
    await service.weekCompare()
    await service.series('quick', undefined, 14)
    await service.series('quick', undefined, 14)
    expect(calls).toEqual({ read: 1, report: 1, clock: 1, weeks: 1, series: 1 })
  })

  it('keeps different arguments apart', async () => {
    const { service, calls } = make()
    await service.report(7)
    await service.report(30)
    await service.series('quick', undefined, 14)
    await service.series('quick', '', 14)
    await service.series('quick', 'word', 14)
    expect(calls.report).toBe(2)
    expect(calls.series).toBe(3)
  })

  it('drops every cached read after a write through apply()', async () => {
    const { service, calls } = make()
    await service.read()
    await service.report(30)
    await service.apply({ ops: [] })
    expect(await service.read()).toEqual({ n: 2 })
    expect(await service.report(30)).toEqual({ days: 30, n: 2 })
    expect(calls).toMatchObject({ read: 2, report: 2 })
  })

  it('does not bump the version when the batch is rejected', async () => {
    const { service, calls } = make()
    await service.read()
    await expect(service.apply({ ops: 'nope' })).rejects.toThrow()
    await service.read()
    expect(calls.read).toBe(1)
  })
})
