/** Итоговая оценка: результаты экзаменов по правилам. Хранит только результат (лучший, последний, когда сдавать снова), задания строит сайт. */
import { BadRequestException, HttpException, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { Db } from '../db/db.service.js'
import { examDraftMail, examMail } from '../mail/templates.js'
import { NotifyService } from '../notify/notify.service.js'
import { logError } from '../log.js'
import { draftRemind } from './draft-remind.js'

const KEY = 'exams'
const NOTIFIED = 'exams:notified'
const LOG = 'exams:log'
/** Сколько последних попыток по правилу хранится с разбором. */
export const KEEP_ATTEMPTS = 10
export const DAY_MS = 86_400_000
/** Сдал: подтвердить через 30 дней. Не сдал или сдавал: пересдача не раньше чем через сутки. */
export const RECHECK_DAYS = 30
export const PASS = 0.85
/** Минимум верных по каждому правилу отдельно: сильные правила не вытягивают слабое. */
export const MIN_RULE = 0.7
/** С какой доли верных по правилу оно считается «своим». */
export const OWN_RULE = 0.8
const DRAFT = 'exams:draft'
/** Ключ единственного экзамена в `exams` (сайт отправляет итог с id `final`). */
const FINAL = 'final'
const MAX_DRAFT = 600_000

export interface ExamResult {
  title: string
  /** лучший результат, доля 0–1 */
  best: number
  /** последний результат, доля 0–1 */
  last: number
  /** когда сдавал последний раз */
  at: number
  /** сдан ли (последняя попытка ≥ PASS) */
  passed: boolean
  /** разбивка по правилам последней попытки: id правила → верных и всего */
  rules: Record<string, { ok: number; total: number }>
  /** когда можно пересдать */
  retryAt: number
  /** когда нужно подтвердить (только у сданных) */
  dueAt: number | null
  tries: number
}
type Store = Record<string, ExamResult>

/** Одна ошибка в попытке: в каком блоке, что спрашивали, что ответил, как правильно. */
export interface ExamMistake { b: string; q: string; y: string; a: string }
export type RuleScores = Record<string, { ok: number; total: number }>
export interface ExamAttempt { at: number; right: number; total: number; passed: boolean; rules: RuleScores; mistakes: ExamMistake[] }

/** Разбивка по правилам из тела запроса: только числа, не больше 40 правил. */
export function cleanRules(v: unknown): RuleScores {
  const out: RuleScores = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, x] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
    const o = x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
    if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !Number.isInteger(o.ok) || !Number.isInteger(o.total)) continue
    const total = o.total as number
    const ok = o.ok as number
    if (total >= 1 && total <= 300 && ok >= 0 && ok <= total) out[id] = { ok, total }
  }
  return out
}

/** Экзамены единиц книги (`1A-6`, `1B-12`): лучший и последний результат в процентах, число попыток; лежат в `meta.exams:units`. */
export interface UnitResult { best: number; last: number; tries: number; at: number }
const UNITS = 'exams:units'
const UNIT_ID = /^(1A|1B)-\d{1,2}$/
/** Применяет одну попытку к сохранённым результатам (чистая функция: проверяется тестом без базы). */
export function applyUnit(store: Record<string, UnitResult>, unit: unknown, right: unknown, total: unknown, now = Date.now()): Record<string, UnitResult> {
  if (typeof unit !== 'string' || !UNIT_ID.test(unit)) throw new BadRequestException({ error: 'invalid unit' })
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 1 || total > 100) throw new BadRequestException({ error: 'invalid unit' })
  if (typeof right !== 'number' || !Number.isInteger(right) || right < 0 || right > total) throw new BadRequestException({ error: 'invalid unit' })
  const pct = Math.round((right / total) * 100)
  const prev = store[unit]
  return { ...store, [unit]: { best: Math.max(prev?.best ?? 0, pct), last: pct, tries: Math.min((prev?.tries ?? 0) + 1, 999), at: now } }
}

/**
 * «Полная проверка» на странице «Повторение» (`meta.exams:review-full`): по каждой группе слов последние проверки с итогом
 * (слова с первого раза верно, «не знаю», с ошибками). Слова хранятся корейской записью.
 */
export interface FullCheck { at: number; ok: string[]; skipped: string[]; wrong: string[] }
const FULL = 'exams:review-full'
const FULL_GROUP = /^[A-Za-z0-9_-]{1,40}$/
export const FULL_KEEP = 60
const FULL_WORDS = 1500
const cleanWords = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100).slice(0, FULL_WORDS) : []
/** Добавляет проверку группы (новые сверху, до FULL_KEEP): чистая функция, проверяется без базы. */
export function applyFull(store: Record<string, FullCheck[]>, body: { group?: unknown; ok?: unknown; skipped?: unknown; wrong?: unknown }, now = Date.now()): Record<string, FullCheck[]> {
  if (typeof body?.group !== 'string' || !FULL_GROUP.test(body.group)) throw new BadRequestException({ error: 'invalid group' })
  const ok = cleanWords(body.ok), skipped = cleanWords(body.skipped), wrong = cleanWords(body.wrong)
  if (ok.length + skipped.length + wrong.length < 2) throw new BadRequestException({ error: 'invalid check' })
  return { ...store, [body.group]: [{ at: now, ok, skipped, wrong }, ...(store[body.group] ?? [])].slice(0, FULL_KEEP) }
}

/**
 * Блиц дня на сервере (`meta.exams:blitz`): итог лучшего блица за каждый из последних 30 дней (по ним сайт считает серию дней подряд) и слабые правила
 * (сколько верных из скольких по каждому правилу, старое затухает), чтобы блиц на любом устройстве чаще брал темы, где были ошибки.
 */
export interface BlitzDay { day: string; right: number; total: number }
export interface BlitzState { days: BlitzDay[]; weak: Record<string, { ok: number; total: number }> }
const BLITZ = 'exams:blitz'
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const BLITZ_DAYS = 30
const WEAK_CAP = 60
const emptyBlitz = (): BlitzState => ({ days: [], weak: {} })

function cleanDays(v: unknown): BlitzDay[] {
  if (!Array.isArray(v)) return []
  const out = new Map<string, BlitzDay>()
  for (const x of v as Record<string, unknown>[]) {
    if (typeof x?.day !== 'string' || !DAY_RE.test(x.day)) continue
    const total = x.total, right = x.right
    if (typeof total !== 'number' || !Number.isInteger(total) || total < 1 || total > 100) continue
    if (typeof right !== 'number' || !Number.isInteger(right) || right < 0 || right > total) continue
    const cur = out.get(x.day)
    if (!cur || right / total > cur.right / cur.total) out.set(x.day, { day: x.day, right, total })
  }
  return [...out.values()].sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, BLITZ_DAYS)
}

/** Правила: id до 40 знаков, числа в пределах; лишнее отбрасывается. */
function cleanWeak(v: unknown): BlitzState['weak'] {
  const out: BlitzState['weak'] = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, o] of Object.entries(v as Record<string, { ok?: unknown; total?: unknown }>).slice(0, 80)) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) continue
    const total = o?.total, ok = o?.ok
    if (typeof total === 'number' && typeof ok === 'number' && Number.isInteger(total) && Number.isInteger(ok) && total >= 1 && total <= 100_000 && ok >= 0 && ok <= total) out[id] = { ok, total }
  }
  return out
}

/** Чистое состояние из присланного (для переноса того, что копилось в браузере). */
export function cleanBlitz(body: unknown): BlitzState {
  const b = (body ?? {}) as { days?: unknown; weak?: unknown }
  return { days: cleanDays(b.days), weak: cleanWeak(b.weak) }
}

/** Применяет итог одного блица: лучший за день и накопление слабых правил (чистая функция: проверяется тестом без базы). */
export function applyBlitz(state: BlitzState, body: { day?: unknown; right?: unknown; total?: unknown; rules?: unknown }): BlitzState {
  const entry = { day: body?.day, right: body?.right, total: body?.total }
  if (cleanDays([entry]).length !== 1) throw new BadRequestException({ error: 'invalid blitz' }) // сам итог проверяем отдельно: плохой не должен «пройти» из-за такого же дня в базе
  const days = cleanDays([...state.days, entry])
  const weak = { ...state.weak }
  for (const [id, r] of Object.entries(cleanWeak(body?.rules))) {
    const c = { ok: (weak[id]?.ok ?? 0) + r.ok, total: (weak[id]?.total ?? 0) + r.total }
    if (c.total > WEAK_CAP) {
      c.ok = Math.round(c.ok / 2)
      c.total = Math.max(1, Math.round(c.total / 2))
    }
    weak[id] = c
  }
  return { days, weak }
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
export function cleanMistakes(v: unknown): ExamMistake[] {
  if (!Array.isArray(v)) return []
  return v.slice(0, 120).flatMap(x => {
    const o = x && typeof x === 'object' ? (x as Record<string, unknown>) : {}
    const m = { b: text(o.b, 60), q: text(o.q, 300), y: text(o.y, 300), a: text(o.a, 300) }
    return m.q && m.a ? [m] : []
  })
}

@Injectable()
export class ExamsService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout
  constructor(private readonly db: Db, private readonly notify: NotifyService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return
    this.timer = setInterval(() => void this.remind().catch(e => logError('напоминание об экзамене:', (e as Error).message)), 10 * 60_000)
    this.timer.unref()
  }

  onModuleDestroy() {
    clearInterval(this.timer)
  }

  private async read(): Promise<Store> {
    try {
      const v = JSON.parse((await this.db.getMeta(KEY)) ?? '{}')
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Store) : {}
    } catch {
      return {}
    }
  }

  /** Разбор попыток по правилу: новые сверху. */
  async log(id: string): Promise<{ attempts: ExamAttempt[] }> {
    try {
      const all = JSON.parse((await this.db.getMeta(LOG)) ?? '{}') as Record<string, ExamAttempt[]>
      return { attempts: Array.isArray(all[id]) ? all[id]! : [] }
    } catch {
      return { attempts: [] }
    }
  }

  async blitz(): Promise<BlitzState> {
    try {
      return cleanBlitz(JSON.parse((await this.db.getMeta(BLITZ)) ?? '{}'))
    } catch {
      return emptyBlitz()
    }
  }

  /** Итог блица. */
  async saveBlitz(body: { day?: unknown; right?: unknown; total?: unknown; rules?: unknown }): Promise<BlitzState> {
    const next = applyBlitz(await this.blitz(), body ?? {})
    await this.db.setMeta(BLITZ, JSON.stringify(next))
    return next
  }

  /** Перенос того, что копилось в браузере: принимается только пока на сервере пусто (чтобы старое не затёрло новое). */
  async importBlitz(body: unknown): Promise<BlitzState> {
    const cur = await this.blitz()
    if (cur.days.length || Object.keys(cur.weak).length) return cur
    const next = cleanBlitz(body)
    await this.db.setMeta(BLITZ, JSON.stringify(next))
    return next
  }

  async units(): Promise<Record<string, UnitResult>> {
    try {
      const v = JSON.parse((await this.db.getMeta(UNITS)) ?? '{}')
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, UnitResult>) : {}
    } catch {
      return {}
    }
  }

  async fullChecks(): Promise<Record<string, FullCheck[]>> {
    try {
      const v = JSON.parse((await this.db.getMeta(FULL)) ?? '{}')
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, FullCheck[]>) : {}
    } catch {
      return {}
    }
  }

  async saveFull(body: { group?: unknown; ok?: unknown; skipped?: unknown; wrong?: unknown }, now = Date.now()) {
    const next = applyFull(await this.fullChecks(), body ?? {}, now)
    await this.db.setMeta(FULL, JSON.stringify(next))
    return { groups: next }
  }

  async saveUnit(body: { unit?: unknown; right?: unknown; total?: unknown }, now = Date.now()) {
    const next = applyUnit(await this.units(), body?.unit, body?.right, body?.total, now)
    await this.db.setMeta(UNITS, JSON.stringify(next))
    return { units: next }
  }

  async list() {
    return { results: await this.read(), pass: PASS, recheckDays: RECHECK_DAYS }
  }

  /** Записать попытку. Пересдача раньше чем через сутки не принимается (429). */
  async submit(body: { id?: unknown; title?: unknown; right?: unknown; total?: unknown; mistakes?: unknown; rules?: unknown }, now = Date.now()) {
    const id = typeof body.id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(body.id) ? body.id : ''
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : ''
    const right = body.right
    const total = body.total
    if (!id || !title || typeof right !== 'number' || typeof total !== 'number' || !Number.isInteger(right) || !Number.isInteger(total) || total < 1 || total > 500 || right < 0 || right > total) {
      throw new BadRequestException({ error: 'неверный результат экзамена' })
    }
    const all = await this.read()
    const prev = all[id]
    if (prev && now < prev.retryAt) throw new HttpException({ error: 'пересдача через сутки', retryAt: prev.retryAt }, 429)
    const share = right / total
    const rules = cleanRules(body.rules)
    // сдан: верных не меньше PASS всего и не меньше MIN_RULE по каждому правилу
    const passed = share >= PASS && Object.values(rules).every(r => r.ok / r.total >= MIN_RULE)
    all[id] = {
      title,
      best: Math.max(prev?.best ?? 0, share),
      last: share,
      at: now,
      passed,
      rules,
      retryAt: now + DAY_MS,
      dueAt: passed ? now + RECHECK_DAYS * DAY_MS : null,
      tries: (prev?.tries ?? 0) + 1,
    }
    await this.db.setMeta(KEY, JSON.stringify(all))
    // разбор попытки: последние KEEP_ATTEMPTS, новые первыми
    let logs: Record<string, ExamAttempt[]> = {}
    try {
      logs = JSON.parse((await this.db.getMeta(LOG)) ?? '{}')
    } catch {
      /* битый журнал начинаем заново */
    }
    logs[id] = [{ at: now, right, total, passed, rules, mistakes: cleanMistakes(body.mistakes) }, ...(Array.isArray(logs[id]) ? logs[id]! : [])].slice(0, KEEP_ATTEMPTS)
    await this.db.setMeta(LOG, JSON.stringify(logs))
    return all[id]
  }

  /** Черновик экзамена между частями: задания всех частей и результаты сохранённых (null, пока часть не пройдена). */
  async draft() {
    try {
      return { draft: JSON.parse((await this.db.getMeta(DRAFT)) ?? 'null') as unknown }
    } catch {
      return { draft: null }
    }
  }

  async saveDraft(body: unknown, now = Date.now()) {
    const text = JSON.stringify(body ?? null)
    if (!body || typeof body !== 'object' || Array.isArray(body) || text.length > MAX_DRAFT) throw new BadRequestException({ error: 'неверный черновик экзамена' })
    // время последнего сохранения ставит сервер: по нему считается напоминание (старые черновики без поля считаются по startedAt)
    await this.db.setMeta(DRAFT, JSON.stringify({ ...(body as object), savedAt: now }))
    return { ok: true }
  }

  async dropDraft() {
    await this.db.setMeta(DRAFT, 'null')
    return { ok: true }
  }

  /** Что пора пройти: сданные, у которых подошёл срок подтверждения; несданные через сутки. */
  due(all: Store, now = Date.now()) {
    return Object.entries(all).filter(([, r]) => (r.passed ? r.dueAt !== null && now >= r.dueAt : now >= r.retryAt)).map(([id, r]) => ({ id, title: r.title }))
  }

  /** Раз в день после 12:00 по времени сервера: одно сообщение со списком того, что пора пройти. */
  async remind(now = new Date()): Promise<'none' | 'early' | 'already' | 'sent' | 'failed'> {
    if (now.getHours() < 12) return 'early'
    const all = await this.read()
    const list = this.due(all, now.getTime())
    // черновик не тронут 3 суток: если нет другого напоминания, шлём о нём (одно сообщение в день на экзамен)
    const stale = list.length ? null : draftRemind((await this.draft()).draft, now.getTime(), all[FINAL]?.at ?? 0)
    if (!list.length && !stale) return 'none'
    const day = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`
    if ((await this.db.getMeta(NOTIFIED)) === day) return 'already'
    await this.db.setMeta(NOTIFIED, day)
    try {
      await this.notify.send(stale ? examDraftMail(stale.saved, stale.parts, process.env.SITE_URL) : examMail(list.map(x => x.title), process.env.SITE_URL))
      return 'sent'
    } catch (e) {
      logError('напоминание об экзамене не отправилось:', (e as Error).message)
      return 'failed'
    }
  }
}
