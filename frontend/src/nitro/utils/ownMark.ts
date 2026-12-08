// Проверка метки владельца в cookie `own`. С секретом `OWN_MARK_SECRET` метка подписана (`<конец срока в секундах>.<hmac-sha256>`, её выдаёт
// сервер владельцу: backend/src/auth/own-mark.ts), старая метка `1` перестаёт приниматься. Без секрета принимается только прежняя `1`.
import { createHmac, timingSafeEqual } from 'node:crypto'

export function isOwnMark(value: string | undefined, secret: string | undefined = process.env.OWN_MARK_SECRET, now = Date.now()): boolean {
  if (!value) return false
  if (!secret) return value === '1'
  const m = /^(\d{9,11})\.([0-9a-f]{64})$/.exec(value)
  if (!m?.[1] || !m[2] || Number(m[1]) * 1000 < now) return false
  const want = createHmac('sha256', secret).update(`own.${m[1]}`).digest()
  return timingSafeEqual(want, Buffer.from(m[2], 'hex'))
}
