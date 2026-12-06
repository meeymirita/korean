/**
 * Учебник Korean Grammar in Use (`/korean/kgu`): какие темы отмечены «пройдено» и история закрепления (попытки с заданиями) хранятся на сервере
 * (`meta.kgu_v1`), чтобы были на всех устройствах владельца. Сервер только хранит и проверяет форму.
 */
import { BadRequestException, Injectable } from '@nestjs/common'
import { Db } from '../db/db.service.js'

/** запись истории: тема, когда, сколько верных из скольких заданий */
export interface KguAttempt { at: number; id: string; right: number; total: number }
export interface KguState { done: Record<string, number>; history: KguAttempt[] }

const KEY = 'kgu_v1'
/** сколько попыток держим: старые отбрасываются */
export const KGU_KEEP = 500
/** id темы: `u15-1` (урок 15, тема 1), `lang-2`, `azov-3`, `app-1` */
export const TOPIC = /^[a-z0-9]{1,6}-\d{1,2}$/
const AT_MIN = 1_600_000_000_000
const AT_MAX = 4_100_000_000_000

const int = (v: unknown, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new BadRequestException({ error: 'invalid kgu' })
  return v
}

/** Проверяет и чистит присланное: только допустимые id и числа, лишние поля отбрасываются. */
export function cleanKgu(body: unknown): KguState {
  const b = (body ?? {}) as { done?: unknown; history?: unknown }
  if (typeof b.done !== 'object' || b.done === null || Array.isArray(b.done) || !Array.isArray(b.history) || b.history.length > KGU_KEEP * 2) throw new BadRequestException({ error: 'invalid kgu' })
  const entries = Object.entries(b.done as Record<string, unknown>)
  if (entries.length > 400) throw new BadRequestException({ error: 'invalid kgu' })
  const done: Record<string, number> = {}
  for (const [id, at] of entries) {
    if (!TOPIC.test(id)) throw new BadRequestException({ error: 'invalid kgu' })
    done[id] = int(at, AT_MIN, AT_MAX)
  }
  const history = b.history.slice(-KGU_KEEP).map((h: Record<string, unknown>) => {
    const id = h?.id
    if (typeof id !== 'string' || !TOPIC.test(id)) throw new BadRequestException({ error: 'invalid kgu' })
    const total = int(h?.total, 1, 200)
    return { at: int(h?.at, AT_MIN, AT_MAX), id, right: int(h?.right, 0, total), total }
  })
  return { done, history }
}

@Injectable()
export class KguStateService {
  constructor(private readonly db: Db) {}

  async get(): Promise<KguState> {
    const raw = await this.db.getMeta(KEY)
    if (!raw) return { done: {}, history: [] }
    try {
      return cleanKgu(JSON.parse(raw))
    } catch {
      return { done: {}, history: [] }
    }
  }

  async set(body: unknown): Promise<KguState> {
    const data = cleanKgu(body)
    await this.db.setMeta(KEY, JSON.stringify(data))
    return data
  }
}
