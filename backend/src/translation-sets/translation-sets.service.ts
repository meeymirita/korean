/** Раздел «Перевод по грамматикам»: пул русских предложений по грамматике и уровню, наборы «в работе» и проверка. Корейские ответы наружу только по ключу. */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { createHash, randomBytes } from 'node:crypto'
import { Db } from '../db/db.service.js'
import { TR_GRAMMARS, TR_POOL_JSON, TR_TAGS } from './pool.data.js'
import { mergeByRu, pickRandom } from './random.js'

export interface PoolRow {
  id: string
  ko: string
  ru: string
  /** главная грамматика */
  g: string
  /** подмешанные */
  x: string[]
  /** слов в корейском предложении */
  w: number
  /** уровень 1–4 */
  l: number
  /** тестовое: склеено из настоящих, настоящие придут от Claude */
  t?: 1
  /** другие верные корейские варианты того же русского предложения (`저는` / `나는`, `가` / `는`): их ответы тоже засчитываются */
  alt?: string[]
}
export interface SetItem {
  no: number
  id: string
  ru: string
  ko: string
  g: string
  l: number
  /** другие верные корейские варианты (только в ключе) */
  alt?: string[]
}
export interface Mistake {
  sentenceId: string
  mine: string
  right: string
  why: string
  topic: string
}

export const LEVELS = [1, 2, 3, 4] as const
export const MAX_SET = 100
export const MAX_SETS = 300

let staticPool: PoolRow[] | null = null
const fixed = () => (staticPool ??= JSON.parse(TR_POOL_JSON) as PoolRow[])
const gramIds = new Set(TR_GRAMMARS.map(g => g.id))
const tags = new Set(TR_TAGS)
/** Предложение относится к грамматике: она главная, а для тем-меток (звуки, даты, `저는/제가`…) ещё и подмешанная. */
export const inGrammar = (r: PoolRow, g: string) => r.g === g || (tags.has(g) && r.x.includes(g))
export const levelOf = (words: number) => (words <= 8 ? 1 : words <= 14 ? 2 : words <= 20 ? 3 : 4)

const text = (v: unknown, field: string, max: number): string => {
  if (typeof v !== 'string' || v.length > max) throw new BadRequestException({ error: `${field}: нужна строка до ${max}` })
  return v.trim()
}

const view = (r: { id: string; status: string; created: bigint; reviewed: bigint | null; score: number | null; items: string; mistakes: string }) => ({
  id: r.id,
  status: r.status as 'work' | 'done' | 'checked',
  created: Number(r.created),
  reviewed: r.reviewed === null ? null : Number(r.reviewed),
  score: r.score,
  items: JSON.parse(r.items) as SetItem[],
  mistakes: JSON.parse(r.mistakes) as Mistake[],
})

@Injectable()
export class TranslationSetsService {
  constructor(private readonly db: Db) {}

  /** Весь пул: пересчитанный сайтом плюс предложения, которые Claude прислал в материалах с `grammar` и `level`. */
  async pool(): Promise<PoolRow[]> {
    const rows = [...fixed()]
    const have = new Set(rows.map(r => r.ko))
    const batches = await (await this.db.orm()).material.findMany({ select: { items: true } })
    for (const b of batches) {
      for (const it of JSON.parse(b.items) as { type?: string; ko?: string; ru?: string; grammar?: string; level?: number }[]) {
        if (it.type !== 'sentence' || !it.ko || !it.ru || !it.grammar || !it.level || !gramIds.has(it.grammar) || have.has(it.ko)) continue
        have.add(it.ko)
        rows.push({ id: 'm' + createHash('sha1').update(it.ko).digest('hex').slice(0, 8), ko: it.ko, ru: it.ru, g: it.grammar, x: [], w: it.ko.trim().split(/\s+/).length, l: it.level })
      }
    }
    return mergeByRu(rows)
  }

  private async allSets() {
    return (await (await this.db.orm()).trSet.findMany({ orderBy: { created: 'desc' } })).map(view)
  }

  /** id предложения → набор и номер, куда оно взято (самый новый набор). */
  private taken(sets: ReturnType<typeof view>[]) {
    const m = new Map<string, { set: string; no: number }>()
    for (const s of [...sets].reverse()) for (const it of s.items) m.set(it.id, { set: s.id, no: it.no })
    return m
  }

  /** Грамматики по порядку прохождения: сколько предложений на каждом уровне, сколько тестовых и сколько уже взято. */
  async grammars() {
    const pool = await this.pool()
    const taken = this.taken(await this.allSets())
    return {
      grammars: TR_GRAMMARS.map(g => {
        const levels = Object.fromEntries(LEVELS.map(l => [l, { n: 0, test: 0, taken: 0 }])) as Record<number, { n: number; test: number; taken: number }>
        for (const r of pool) {
          if (!inGrammar(r, g.id)) continue
          const c = levels[r.l]!
          c.n++
          if (r.t) c.test++
          if (taken.has(r.id)) c.taken++
        }
        return { ...g, levels }
      }),
    }
  }

  /** Русские предложения одной грамматики и уровня. Корейского здесь нет. */
  async sentences(grammar: unknown, level: unknown) {
    const l = Number(level)
    if (typeof grammar !== 'string' || !gramIds.has(grammar) || !LEVELS.includes(l as 1)) throw new BadRequestException({ error: 'нужны grammar и level 1–4' })
    const taken = this.taken(await this.allSets())
    const items = (await this.pool())
      .filter(r => inGrammar(r, grammar) && r.l === l)
      .sort((a, b) => b.w - a.w) // сначала подлиннее: на уровне 1 есть и совсем короткие (в уровень входит всё до 8 слов)
      .map(r => ({ id: r.id, ru: r.ru, words: r.w, extra: r.x, test: !!r.t, taken: taken.get(r.id) ?? null }))
    return { grammar, level: l, items }
  }

  /** Случайный набор из всего пула: свободные предложения, у которых есть уровень и главная грамматика (id и русский текст, корейского нет). */
  async random(count: unknown) {
    const n = Math.min(Math.max(Math.trunc(Number(count)) || 15, 1), 50)
    const taken = this.taken(await this.allSets())
    const free = (await this.pool()).filter(r => !taken.has(r.id) && gramIds.has(r.g))
    return { items: pickRandom(free, n).map(r => ({ id: r.id, ru: r.ru, g: r.g, l: r.l })) }
  }

  async create(body: unknown) {
    const b = (body ?? {}) as { ids?: unknown; grammars?: unknown }
    const ids = b.ids
    // grammars: id предложения → грамматика, из списка которой оно выбрано (нужно для тем-меток; без неё записывается главная)
    const chosen = b.grammars && typeof b.grammars === 'object' && !Array.isArray(b.grammars) ? (b.grammars as Record<string, unknown>) : {}
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_SET || ids.some(i => typeof i !== 'string')) throw new BadRequestException({ error: `ids: от 1 до ${MAX_SET} предложений` })
    const unique = [...new Set(ids as string[])]
    const pool = new Map((await this.pool()).map(r => [r.id, r]))
    const db = await this.db.orm()
    if ((await db.trSet.count()) >= MAX_SETS) throw new BadRequestException({ error: 'too many sets' })
    const items: SetItem[] = unique.map((id, i) => {
      const r = pool.get(id)
      if (!r) throw new BadRequestException({ error: `нет предложения ${id}` })
      const want = chosen[id]
      const g = typeof want === 'string' && gramIds.has(want) && inGrammar(r, want) ? want : r.g
      return { no: i + 1, id, ru: r.ru, ko: r.ko, g, l: r.l, ...(r.alt?.length ? { alt: r.alt } : {}) }
    })
    const row = await db.trSet.create({ data: { id: randomBytes(4).toString('hex'), created: BigInt(Date.now()), items: JSON.stringify(items) } })
    return this.publicView(view(row), false)
  }

  /** Набор без корейского ответа; ответы видны, только когда набор проверен (или по ключу). */
  private publicView(s: ReturnType<typeof view>, key: boolean) {
    const open = key || s.status === 'checked'
    return { ...s, items: s.items.map(({ ko, alt, ...rest }) => (open ? { ...rest, ko, ...(alt?.length ? { alt } : {}) } : rest)) }
  }

  /** Список наборов; `status` оставляет только нужные (Claude берёт `done`: «выполнено, ждёт проверки»). */
  async list(status?: string) {
    return {
      sets: (await this.allSets()).filter(s => !status || s.status === status).map(s => ({ id: s.id, status: s.status, created: s.created, reviewed: s.reviewed, score: s.score, count: s.items.length, mistakes: s.mistakes.length })),
    }
  }

  private async one(id: string) {
    const row = await (await this.db.orm()).trSet.findUnique({ where: { id } })
    if (!row) throw new NotFoundException({ error: 'not found' })
    return view(row)
  }

  async get(id: string, key = false) {
    return this.publicView(await this.one(id), key)
  }

  /** Отметка владельца: `done` (выполнено в тетради, ждёт проверки) или обратно `work`; проверенный набор не меняется. */
  async setStatus(id: string, body: unknown) {
    const status = ((body ?? {}) as { status?: unknown }).status
    if (status !== 'work' && status !== 'done') throw new BadRequestException({ error: 'status: work или done' })
    const set = await this.one(id)
    if (set.status === 'checked') throw new BadRequestException({ error: 'набор уже проверен' })
    const row = await (await this.db.orm()).trSet.update({ where: { id }, data: { status } })
    return this.publicView(view(row), false)
  }

  /** Проверка набора (токен записи): оценка и ошибки; ошибки идут и в общую сводку `/api/learning`. */
  async review(id: string, body: unknown) {
    const set = await this.one(id)
    const b = (body ?? {}) as { score?: unknown; mistakes?: unknown }
    if (typeof b.score !== 'number' || !Number.isInteger(b.score) || b.score < 0 || b.score > set.items.length) throw new BadRequestException({ error: `score: целое от 0 до ${set.items.length}` })
    if (!Array.isArray(b.mistakes) || b.mistakes.length > 200) throw new BadRequestException({ error: 'mistakes: список до 200' })
    const known = new Map(set.items.map(i => [i.id, i]))
    const mistakes: Mistake[] = b.mistakes.map((raw: unknown, i: number) => {
      const m = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
      const sentenceId = text(m.sentenceId, `mistakes[${i}].sentenceId`, 20)
      const item = known.get(sentenceId)
      if (!item) throw new BadRequestException({ error: `mistakes[${i}]: предложения ${sentenceId} нет в наборе` })
      const topic = text(m.topic ?? '', `mistakes[${i}].topic`, 120) || TR_GRAMMARS.find(g => g.id === item.g)?.ko || ''
      return { sentenceId, mine: text(m.mine ?? '', `mistakes[${i}].mine`, 400), right: text(m.right ?? '', `mistakes[${i}].right`, 400) || item.ko, why: text(m.why ?? '', `mistakes[${i}].why`, 600), topic }
    })
    const row = await (await this.db.orm()).trSet.update({ where: { id }, data: { status: 'checked', reviewed: BigInt(Date.now()), score: b.score, mistakes: JSON.stringify(mistakes) } })
    return this.publicView(view(row), false)
  }

  async remove(id: string) {
    const r = await (await this.db.orm()).trSet.deleteMany({ where: { id } })
    if (!r.count) throw new NotFoundException({ error: 'not found' })
    return { ok: true }
  }

  /** По каждой грамматике и уровню: сколько предложений сделано (в проверенных наборах) и сколько с ошибкой. */
  async stats() {
    const sets = (await this.allSets()).filter(s => s.status === 'checked')
    const cell = new Map<string, { done: Set<string>; bad: Set<string> }>()
    for (const s of sets) {
      const wrong = new Set(s.mistakes.map(m => m.sentenceId))
      for (const it of s.items) {
        const c = cell.get(`${it.g}:${it.l}`) ?? { done: new Set<string>(), bad: new Set<string>() }
        c.done.add(it.id)
        if (wrong.has(it.id)) c.bad.add(it.id)
        cell.set(`${it.g}:${it.l}`, c)
      }
    }
    return {
      rows: [...cell].map(([k, c]) => {
        const [grammar, level] = k.split(':')
        return { grammar: grammar!, level: Number(level), done: c.done.size, bad: c.bad.size }
      }),
    }
  }

  /** Для `/api/learning`: ошибки проверенных наборов в виде элементов `mistake`. */
  async mistakeBatches() {
    return (await this.allSets())
      .filter(s => s.status === 'checked' && s.mistakes.length)
      .map(s => ({ created: s.reviewed ?? s.created, items: s.mistakes.map(m => ({ type: 'mistake', no: m.sentenceId, mine: m.mine, right: m.right, why: m.why, topic: m.topic })) as unknown[] }))
  }
}
