/**
 * «План: Корея» (`/korean/plan-korea`): один JSON с вузами, деньгами, GKS и планом по полугодиям. Его присылает Claude из десктопного приложения
 * (`POST /api/korea-plan` по токену входящих с записью) или владелец. Сервер хранит последнюю версию (`meta.korea_plan_v1`) и до 30 прежних
 * (`meta.korea_plan_hist_v1`), чтобы можно было откатить, если пришло лишнее. Расчёты (прогноз, темп, деньги) делает сайт из присланных вводных
 * (`frontend/src/lib/koreaPlan.ts`), сервер только проверяет форму. Формат: `docs/korea-plan.md`.
 * Курс воны к рублю сервер берёт у Банка России (`/rate`, кэш 6 часов в `meta.korea_rate_v1`): так «курс ЦБ» на странице не записан руками.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Db } from '../db/db.service.js'

const RATE_KEY = 'korea_rate_v1'
const CBR_URL = 'https://www.cbr.ru/scripts/XML_daily.asp'
/** Курс обновляется не чаще раза в 6 часов: ЦБ меняет его раз в день. */
const RATE_TTL = 6 * 3600_000
const KEY = 'korea_plan_v1'
const HIST = 'korea_plan_hist_v1'
export const PLAN_KEEP = 30
/** Предел размера одного плана, байт (боевой JSON около 60 КБ). */
export const PLAN_MAX = 400_000

export interface CbrRate { at: number; date: string; rub1000: number }

/** Из XML Банка России достаёт курс воны: рублей за ₩1 000 и дату курса. */
export function parseCbrRate(xml: string): { date: string; rub1000: number } | null {
  const date = /<ValCurs[^>]*\sDate="(\d{2}\.\d{2}\.\d{4})"/.exec(xml)?.[1]
  const block = /<Valute\b(?:(?!<\/Valute>)[\s\S])*?<CharCode>KRW<\/CharCode>(?:(?!<\/Valute>)[\s\S])*<\/Valute>/.exec(xml)?.[0]
  const nominal = Number(/<Nominal>(\d+)<\/Nominal>/.exec(block ?? '')?.[1])
  const value = Number(/<Value>([\d\s]+,\d+)<\/Value>/.exec(block ?? '')?.[1]?.replace(/\s/g, '').replace(',', '.'))
  if (!date || !block || !nominal || !value) return null
  return { date, rub1000: Math.round((value / nominal) * 1000 * 10000) / 10000 }
}

export interface PlanDoc { [key: string]: unknown }
export interface PlanVersion { at: number; title: string; size: number }
interface Stored { at: number; doc: PlanDoc }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Проверка формы: сайт без этих полей ничего не нарисует; остальные разделы необязательны. */
export function cleanPlan(body: unknown): PlanDoc {
  if (!isObj(body)) throw new BadRequestException({ error: 'ожидается JSON-объект плана' })
  if (JSON.stringify(body).length > PLAN_MAX) throw new BadRequestException({ error: 'план больше 400 КБ' })
  const meta = body.meta
  if (!isObj(meta) || typeof meta.title !== 'string' || !meta.title.trim()) throw new BadRequestException({ error: 'нужен meta.title' })
  if (!isObj(body.params)) throw new BadRequestException({ error: 'нужен объект params (вводные: курс, год старта, рост платы)' })
  const unis = body.universities
  if (!Array.isArray(unis) || !unis.length || unis.length > 60) throw new BadRequestException({ error: 'universities: список от 1 до 60 вузов' })
  for (const u of unis) {
    if (!isObj(u) || typeof u.id !== 'string' || typeof u.name !== 'string' || typeof u.tuition_per_semester !== 'number') throw new BadRequestException({ error: 'вуз: нужны id, name и tuition_per_semester (число)' })
  }
  for (const k of ['findings', 'dormitories', 'plan', 'check_more', 'questions', 'sources']) {
    if (body[k] !== undefined && !Array.isArray(body[k])) throw new BadRequestException({ error: `${k}: ожидается список` })
  }
  return body
}

@Injectable()
export class KoreaPlanService {
  constructor(private readonly db: Db) {}

  private async read<T>(key: string, fallback: T): Promise<T> {
    const raw = await this.db.getMeta(key)
    if (!raw) return fallback
    try {
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  /** Курс воны от Банка России: свежий из кэша или с сайта ЦБ; при сбое прежний с пометкой `stale`, без данных `null`. */
  async rate(): Promise<(CbrRate & { stale?: boolean }) | null> {
    const cached = await this.read<CbrRate | null>(RATE_KEY, null)
    if (cached && Date.now() - cached.at < RATE_TTL) return cached
    try {
      const res = await fetch(CBR_URL, { signal: AbortSignal.timeout(8_000) })
      if (!res.ok) throw new Error(`ЦБ ответил ${res.status}`)
      const parsed = parseCbrRate(new TextDecoder('latin1').decode(await res.arrayBuffer()))
      if (!parsed) throw new Error('в ответе ЦБ нет воны')
      const fresh: CbrRate = { at: Date.now(), ...parsed }
      await this.db.setMeta(RATE_KEY, JSON.stringify(fresh))
      return fresh
    } catch {
      return cached ? { ...cached, stale: true } : null
    }
  }

  /** Последняя версия или `{ doc: null }`, пока ничего не присылали. */
  async get(): Promise<{ at: number | null; doc: PlanDoc | null }> {
    const cur = await this.read<Stored | null>(KEY, null)
    return cur ? { at: cur.at, doc: cur.doc } : { at: null, doc: null }
  }

  /** Принять новую версию: прежняя уходит в историю. */
  async save(body: unknown): Promise<{ at: number; versions: number }> {
    const doc = cleanPlan(body)
    const prev = await this.read<Stored | null>(KEY, null)
    const hist = await this.read<Stored[]>(HIST, [])
    if (prev) hist.push(prev)
    const kept = hist.slice(-PLAN_KEEP)
    const at = Date.now()
    await this.db.setMeta(HIST, JSON.stringify(kept))
    await this.db.setMeta(KEY, JSON.stringify({ at, doc } satisfies Stored))
    return { at, versions: kept.length }
  }

  /** Прежние версии, новые сверху (без самих данных). */
  async versions(): Promise<PlanVersion[]> {
    const hist = await this.read<Stored[]>(HIST, [])
    return hist.map(h => ({ at: h.at, title: String((h.doc.meta as { title?: string } | undefined)?.title ?? ''), size: JSON.stringify(h.doc).length })).reverse()
  }

  /** Вернуть версию из истории: она становится последней, текущая сама уходит в историю. */
  async restore(at: number): Promise<{ at: number }> {
    const hist = await this.read<Stored[]>(HIST, [])
    const found = hist.find(h => h.at === at)
    if (!found) throw new NotFoundException({ error: 'такой версии нет' })
    return this.save(found.doc)
  }
}
