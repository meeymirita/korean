import { KEY_LABELS, type Key } from '@/lib/hangulKeys'

/**
 * Статистика тренажёра «Печать на корейском»: раунды и клавиши, на которых ошибаешься.
 * Лежит в `localStorage['kb_stats']` (только в браузере), чистые функции без обращения к хранилищу: так их проверяет тест.
 */

/** Один законченный раунд */
export interface KbRound {
  /** когда закончен (мс) */
  t: number
  /** уровень: `letters`, `words`, `custom`… */
  level: string
  /** нажатий в минуту */
  cpm: number
  /** точность, % */
  acc: number
  /** время, с */
  sec: number
  /** верных нажатий */
  keys: number
  /** ошибок */
  err: number
}

/** Нажатия одной клавиши: сколько раз её ждали и нажали верно / сколько раз вместо неё нажали другую */
export interface KbKeyStat {
  hit: number
  miss: number
}

export interface KbStats {
  rounds: KbRound[]
  /** ключ `KeyR` или `KeyR^` (с Shift) → счётчики */
  keys: Record<string, KbKeyStat>
}

export const KB_STATS_KEY = 'kb_stats'
/** Сколько раундов помнить: старые отбрасываются */
export const MAX_ROUNDS = 300

export const emptyStats = (): KbStats => ({ rounds: [], keys: {} })

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** Читает сохранённое: любой мусор даёт пустую статистику, битые записи пропускаются. */
export function parseStats(raw: string | null): KbStats {
  if (!raw) return emptyStats()
  try {
    const o = JSON.parse(raw) as Partial<KbStats> | null
    const rounds = (Array.isArray(o?.rounds) ? o.rounds : []).flatMap(r => {
      const x = r as Partial<KbRound> | null
      const [t, cpm, acc, sec, keys, err] = [num(x?.t), num(x?.cpm), num(x?.acc), num(x?.sec), num(x?.keys), num(x?.err)]
      if (typeof x?.level !== 'string' || t === null || cpm === null || acc === null || sec === null || keys === null || err === null) return []
      return [{ t, level: x.level, cpm, acc, sec, keys, err }]
    })
    const keys: Record<string, KbKeyStat> = {}
    for (const [k, v] of Object.entries(o?.keys && typeof o.keys === 'object' ? o.keys : {})) {
      const hit = num((v as KbKeyStat | null)?.hit)
      const miss = num((v as KbKeyStat | null)?.miss)
      if (hit !== null && miss !== null) keys[k] = { hit, miss }
    }
    return { rounds: rounds.slice(-MAX_ROUNDS), keys }
  } catch {
    return emptyStats()
  }
}

/** Идентификатор клавиши для счётчиков */
export const keyId = (k: Key) => k.code + (k.shift ? '^' : '')

/** Подпись клавиши: корейская буква с латинской клавишей («ㅂ · Q»), для пробела и знаков своё слово */
export function keyName(id: string): string {
  const shift = id.endsWith('^')
  const code = shift ? id.slice(0, -1) : id
  if (code.startsWith('Key')) {
    const letter = code.slice(3).toLowerCase()
    const ko = KEY_LABELS[letter]?.[shift ? 1 : 0]
    return ko ? `${ko} · ${shift ? 'Shift+' : ''}${letter.toUpperCase()}` : id
  }
  return { Space: 'пробел', Period: 'точка', Comma: 'запятая', Slash: 'знак ?', Digit1: 'знак !' }[code] ?? id
}

/** Добавляет раунд и счётчики клавиш; возвращает новую статистику, прежнюю не меняет */
export function addRound(s: KbStats, round: KbRound, keys: Record<string, KbKeyStat>): KbStats {
  const merged: Record<string, KbKeyStat> = { ...s.keys }
  for (const [id, v] of Object.entries(keys)) {
    const old = merged[id] ?? { hit: 0, miss: 0 }
    merged[id] = { hit: old.hit + v.hit, miss: old.miss + v.miss }
  }
  return { rounds: [...s.rounds, round].slice(-MAX_ROUNDS), keys: merged }
}

const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0)
const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString()

export interface KbSummary {
  rounds: number
  /** верных нажатий за всё время */
  keys: number
  /** секунд за печатью */
  sec: number
  /** средняя скорость и точность по последним 10 раундам */
  cpm: number
  acc: number
  /** то же за сегодня */
  todayRounds: number
  todayKeys: number
  todaySec: number
  /** скорость предыдущих 10 раундов (до последних 10): чтобы показать рост; 0, если раундов меньше 20 */
  prevCpm: number
}

export function summarize(s: KbStats, now = Date.now()): KbSummary {
  const r = s.rounds
  const last = r.slice(-10)
  const prev = r.length >= 20 ? r.slice(-20, -10) : []
  const today = r.filter(x => sameDay(x.t, now))
  const sum = (a: KbRound[], f: (x: KbRound) => number) => a.reduce((n, x) => n + f(x), 0)
  return {
    rounds: r.length,
    keys: sum(r, x => x.keys),
    sec: sum(r, x => x.sec),
    cpm: avg(last.map(x => x.cpm)),
    acc: avg(last.map(x => x.acc)),
    todayRounds: today.length,
    todayKeys: sum(today, x => x.keys),
    todaySec: sum(today, x => x.sec),
    prevCpm: avg(prev.map(x => x.cpm)),
  }
}

export interface KbLevelStat {
  level: string
  rounds: number
  best: number
  cpm: number
  acc: number
}

/** По уровням: сколько раундов, лучшая и средняя скорость, средняя точность; только те уровни, где были раунды */
export function byLevel(s: KbStats, order: string[]): KbLevelStat[] {
  return order.flatMap(level => {
    const r = s.rounds.filter(x => x.level === level)
    if (!r.length) return []
    return [{ level, rounds: r.length, best: Math.max(...r.map(x => x.cpm)), cpm: avg(r.map(x => x.cpm)), acc: avg(r.map(x => x.acc)) }]
  })
}

export interface KbHardKey {
  id: string
  name: string
  miss: number
  tries: number
  /** доля ошибок, % */
  rate: number
}

/** Клавиши, на которых чаще всего ошибаешься: не меньше `minTries` попыток и хотя бы одна ошибка, худшие первыми */
export function hardKeys(s: KbStats, limit = 6, minTries = 5): KbHardKey[] {
  return Object.entries(s.keys)
    .map(([id, v]) => ({ id, name: keyName(id), miss: v.miss, tries: v.hit + v.miss, rate: Math.round((v.miss / Math.max(1, v.hit + v.miss)) * 100) }))
    .filter(k => k.tries >= minTries && k.miss > 0)
    .sort((a, b) => b.rate - a.rate || b.miss - a.miss)
    .slice(0, limit)
}

/** Время словами: «45 с», «12 мин», «2 ч 5 мин» */
export function fmtTime(sec: number): string {
  if (sec < 60) return `${sec} с`
  const m = Math.round(sec / 60)
  return m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч ${m % 60} мин`
}
