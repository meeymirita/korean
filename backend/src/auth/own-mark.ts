import { createHmac } from 'node:crypto'

/** Сколько дней живёт метка владельца. */
export const OWN_MARK_DAYS = 365

/**
 * Метка владельца для cookie `own` (её читает серверная часть сайта: не считает заходы владельца и не применяет к нему защиту от парсинга словаря).
 * С секретом `OWN_MARK_SECRET` метка подписана и сама истекает: `<конец срока в секундах>.<hmac-sha256>`, подделать её нельзя.
 * Без секрета остаётся прежняя метка `1` (её может поставить кто угодно): включи секрет в `.env`, `docs/hosting.md`.
 * Проверка подписи на стороне сайта: `frontend/src/nitro/utils/ownMark.ts`, формат обязан совпадать (тест `tests/own-mark.test.mjs`).
 */
export function ownMark(secret: string | undefined, now = Date.now()): string {
  if (!secret) return '1'
  const exp = Math.floor(now / 1000) + OWN_MARK_DAYS * 86400
  return `${exp}.${createHmac('sha256', secret).update(`own.${exp}`).digest('hex')}`
}
