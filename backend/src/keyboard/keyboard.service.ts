/**
 * Статистика тренажёра «Печать на корейском» (`/game/home?game=keyboard`): раунды и счётчики клавиш на сервере (`meta.keyboard_stats_v1`),
 * чтобы были на всех устройствах владельца. Сервер хранит и складывает; скорость и точность считает сайт (`frontend/src/data/korean/keyboardStats.ts`).
 */
import { BadRequestException, Injectable } from '@nestjs/common'
import { Db } from '../db/db.service.js'

export interface KbRound { t: number; level: string; cpm: number; acc: number; sec: number; keys: number; err: number }
export interface KbKeyStat { hit: number; miss: number }
export interface KbData { rounds: KbRound[]; keys: Record<string, KbKeyStat> }

const KEY = 'keyboard_stats_v1'
/** Сколько раундов держим: старые отбрасываются (то же число, что `MAX_ROUNDS` на сайте). */
export const KB_KEEP = 300
export const KB_LEVELS = ['letters', 'syllables', 'words', 'sentences', 'dictation', 'custom']
const KEY_ID = /^(Key[A-Z]|Space|Period|Comma|Slash|Digit1)\^?$/
const AT_MIN = 1_600_000_000_000
const AT_MAX = 4_100_000_000_000
/** Потолок счётчика клавиши: чтобы мусор не раздул число. */
const COUNT_MAX = 1_000_000_000

const bad = () => new BadRequestException({ error: 'invalid keyboard stats' })
const int = (v: unknown, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw bad()
  return v
}

export function cleanRound(r: unknown): KbRound {
  const x = (r ?? {}) as Record<string, unknown>
  if (typeof x.level !== 'string' || !KB_LEVELS.includes(x.level)) throw bad()
  return { t: int(x.t, AT_MIN, AT_MAX), level: x.level, cpm: int(x.cpm, 0, 5000), acc: int(x.acc, 0, 100), sec: int(x.sec, 0, 86_400), keys: int(x.keys, 0, 200_000), err: int(x.err, 0, 200_000) }
}

export function cleanKeys(k: unknown): Record<string, KbKeyStat> {
  if (!k || typeof k !== 'object' || Array.isArray(k)) throw bad()
  const entries = Object.entries(k as Record<string, unknown>)
  if (entries.length > 80) throw bad()
  const out: Record<string, KbKeyStat> = {}
  for (const [id, v] of entries) {
    if (!KEY_ID.test(id)) throw bad()
    const s = (v ?? {}) as Record<string, unknown>
    out[id] = { hit: int(s.hit, 0, COUNT_MAX), miss: int(s.miss, 0, COUNT_MAX) }
  }
  return out
}

/** Проверяет и чистит всю статистику: лишние поля отбрасываются, лишние раунды (старые) отрезаются. */
export function cleanKb(body: unknown): KbData {
  const b = (body ?? {}) as { rounds?: unknown; keys?: unknown }
  if (!Array.isArray(b.rounds) || b.rounds.length > KB_KEEP * 2) throw bad()
  return { rounds: b.rounds.slice(-KB_KEEP).map(cleanRound), keys: cleanKeys(b.keys ?? {}) }
}

/** Добавляет раунд и счётчики клавиш к имеющемуся. */
export function mergeRound(s: KbData, round: KbRound, keys: Record<string, KbKeyStat>): KbData {
  const merged = { ...s.keys }
  for (const [id, v] of Object.entries(keys)) {
    const old = merged[id] ?? { hit: 0, miss: 0 }
    merged[id] = { hit: Math.min(COUNT_MAX, old.hit + v.hit), miss: Math.min(COUNT_MAX, old.miss + v.miss) }
  }
  return { rounds: [...s.rounds, round].slice(-KB_KEEP), keys: merged }
}

const empty = (): KbData => ({ rounds: [], keys: {} })

@Injectable()
export class KeyboardService {
  constructor(private readonly db: Db) {}

  async get(): Promise<KbData> {
    const raw = await this.db.getMeta(KEY)
    if (!raw) return empty()
    try {
      return cleanKb(JSON.parse(raw))
    } catch {
      return empty()
    }
  }

  /** Новый раунд: прибавляется к тому, что уже на сервере. */
  async add(body: unknown): Promise<KbData> {
    const b = (body ?? {}) as { round?: unknown; keys?: unknown }
    const data = mergeRound(await this.get(), cleanRound(b.round), cleanKeys(b.keys ?? {}))
    await this.db.setMeta(KEY, JSON.stringify(data))
    return data
  }

  /** Разовый перенос из браузера: принимается, только пока на сервере пусто; иначе возвращается то, что есть. */
  async migrate(body: unknown): Promise<KbData> {
    const now = await this.get()
    if (now.rounds.length) return now
    const data = cleanKb(body)
    await this.db.setMeta(KEY, JSON.stringify(data))
    return data
  }

  async reset(): Promise<KbData> {
    await this.db.setMeta(KEY, JSON.stringify(empty()))
    return empty()
  }
}
