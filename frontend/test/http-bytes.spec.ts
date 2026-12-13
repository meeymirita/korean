import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchBytes } from '../src/lib/http'

const stream = (parts: number[][], hang = false) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of parts) c.enqueue(new Uint8Array(p))
      if (!hang) c.close()
    },
  })
const reply = (body: ReadableStream<Uint8Array>, status = 200) => new Response(body, { status, headers: { 'content-length': '6' } })

afterEach(() => vi.unstubAllGlobals())

describe('fetchBytes: файл целиком, с таймаутом на всю передачу', () => {
  it('собирает куски в один буфер и сообщает прогресс', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(stream([[1, 2, 3], [4, 5, 6]]))))
    const seen: number[] = []
    const r = await fetchBytes('/x', {}, 1000, got => seen.push(got))
    expect(r.status).toBe(200)
    expect([...new Uint8Array(r.bytes)]).toEqual([1, 2, 3, 4, 5, 6])
    expect(seen).toEqual([3, 6])
  })

  it('тело застряло после заголовков: не висит вечно, а говорит, сколько получено', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_u: unknown, init: RequestInit) => {
      const body = stream([[1, 2, 3]], true)
      init.signal?.addEventListener('abort', () => void body.cancel().catch(() => undefined))
      return reply(body)
    }))
    await expect(fetchBytes('/x', {}, 80)).rejects.toThrow(/не дочитался.*получено/)
  })

  it('статус ошибки возвращается, чтобы вызывающий сам решил, что показать', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply(stream([[123]]), 404)))
    expect((await fetchBytes('/x')).status).toBe(404)
  })
})
