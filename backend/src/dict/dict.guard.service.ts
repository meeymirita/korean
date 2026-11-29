// Журнал защиты словаря от сбора: серверная часть сайта (frontend/src/nitro/middleware/scrape-guard.ts) сообщает сюда, когда адрес получил подмену,
// отказ или попал в ловушку. События пишутся в журнал (таблица events), о ловушке и отказе уходит оповещение в Telegram (`events.service.ts`).
import { Injectable } from '@nestjs/common'
import { Db } from '../db/db.service.js'
import { Events } from '../events/events.service.js'

export const GUARD_KINDS = ['decoy', 'trap', 'block', 'bulk'] as const
export type GuardKind = (typeof GUARD_KINDS)[number]
const TYPES = GUARD_KINDS.map(k => `scrape_${k}`)
/** Одно и то же (адрес и вид) в журнал не чаще раза в 10 минут: сборщик делает тысячи запросов. */
const EVERY = 600_000

@Injectable()
export class DictGuard {
  private readonly last = new Map<string, number>()

  constructor(
    private readonly db: Db,
    private readonly events: Events,
  ) {}

  /** Записывает срабатывание защиты. Ничего не бросает наружу. */
  async record(input: { kind?: unknown; ip?: unknown; path?: unknown; ua?: unknown }, now = Date.now()): Promise<boolean> {
    const kind = GUARD_KINDS.find(k => k === input.kind)
    const ip = typeof input.ip === 'string' ? input.ip.slice(0, 64) : ''
    if (!kind || !ip) return false
    const key = `${kind}:${ip}`
    if (now - (this.last.get(key) ?? 0) < EVERY) return false
    if (this.last.size > 2000) this.last.clear()
    this.last.set(key, now)
    const path = typeof input.path === 'string' ? input.path.slice(0, 80) : ''
    const ua = typeof input.ua === 'string' ? input.ua.replace(/\s+/g, ' ').slice(0, 50) : ''
    await this.events.log(`scrape_${kind}`, `${ip} ${path}${ua ? ' · ' + ua : ''}`, ip)
    return true
  }

  /** Итоги за последние дни: сколько срабатываний каждого вида и сколько разных адресов, последние адреса. */
  async summary(days = 7, now = Date.now()) {
    const rows = await (await this.db.orm()).event.findMany({
      where: { type: { in: TYPES }, t: { gte: BigInt(now - days * 86_400_000) } },
      select: { t: true, type: true, info: true },
      orderBy: { id: 'desc' },
      take: 2000,
    })
    const kinds = Object.fromEntries(GUARD_KINDS.map(k => [k, { events: 0, addresses: 0 }])) as Record<GuardKind, { events: number; addresses: number }>
    const seen = new Map<GuardKind, Set<string>>(GUARD_KINDS.map(k => [k, new Set<string>()]))
    for (const r of rows) {
      const kind = r.type.slice('scrape_'.length) as GuardKind
      if (!kinds[kind]) continue
      kinds[kind].events++
      seen.get(kind)!.add(r.info.split(' ')[0] ?? '')
    }
    for (const k of GUARD_KINDS) kinds[k].addresses = seen.get(k)!.size
    return { days, kinds, recent: rows.slice(0, 15).map(r => ({ t: Number(r.t), type: r.type, info: r.info })) }
  }
}
