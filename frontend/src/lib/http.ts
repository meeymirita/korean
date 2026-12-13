/** Все запросы к серверу идут через fetchT: у каждого есть таймаут, зависший запрос не держит сайт. */
export const TIMEOUT = 15_000
/** Загрузка файла и скачивание картинки идут дольше. */
export const LONG_TIMEOUT = 120_000

export function fetchT(input: RequestInfo | URL, init: RequestInit = {}, ms = TIMEOUT): Promise<Response> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), ms)
  return fetch(input, { ...init, signal: init.signal ?? ctl.signal })
    .catch(e => {
      throw (e as Error)?.name === 'AbortError' ? new Error('сервер не отвечает, попробуйте позже') : e
    })
    .finally(() => clearTimeout(timer))
}

/**
 * Скачивание файла целиком. Таймаут `fetchT` снимается, когда пришли заголовки, а тело может застрять (прокси, обрыв),
 * и тогда `arrayBuffer()` ждёт вечно. Здесь таймер идёт на всю передачу, тело читается кусками и сообщает прогресс.
 */
export async function fetchBytes(input: RequestInfo | URL, init: RequestInit = {}, ms = LONG_TIMEOUT, onProgress?: (got: number, total: number) => void): Promise<{ status: number; bytes: ArrayBuffer }> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), ms)
  let got = 0
  let total = 0
  try {
    const res = await fetch(input, { ...init, signal: ctl.signal })
    total = Number(res.headers.get('content-length')) || 0
    const reader = res.body?.getReader()
    if (!reader) return { status: res.status, bytes: await res.arrayBuffer() }
    const chunks: Uint8Array[] = []
    // чтение тела обрывается вместе с запросом не во всех средах: ждём ещё и сигнал, иначе застрявшее тело висело бы вечно
    const aborted = new Promise<never>((_, reject) => ctl.signal.addEventListener('abort', () => (void reader.cancel().catch(() => undefined), reject(new DOMException('aborted', 'AbortError')))))
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), aborted])
      if (ctl.signal.aborted) throw new DOMException('aborted', 'AbortError')
      if (done) break
      chunks.push(value)
      got += value.length
      onProgress?.(got, total)
    }
    const out = new Uint8Array(got)
    let at = 0
    for (const c of chunks) (out.set(c, at), (at += c.length))
    return { status: res.status, bytes: out.buffer }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') {
      const kb = (n: number) => `${Math.round(n / 1024)} КБ`
      throw new Error(`файл не дочитался за ${Math.round(ms / 1000)} с${got || total ? ` (получено ${kb(got)}${total ? ` из ${kb(total)}` : ''})` : ''}: проверь соединение и попробуй ещё раз`)
    }
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/** Понятный текст ошибки запроса: «Failed to fetch» и подобное браузерное превращается в «сервер недоступен» или «нет интернета». */
export function errText(e: unknown): string {
  const m = (e as Error)?.message ?? ''
  if (/^(Failed to fetch|Load failed|NetworkError|Network request failed)/i.test(m))
    return typeof navigator !== 'undefined' && navigator.onLine === false ? 'нет интернета' : 'сервер недоступен'
  return m
}
