/**
 * «План: Корея» (`/korean/plan-korea`): один JSON с вузами, деньгами, GKS и планом по полугодиям. Его присылает Claude из десктопного приложения
 * (`POST /api/korea-plan` по токену входящих с записью) или владелец. Сервер хранит последнюю версию (`meta.korea_plan_v1`) и до 30 прежних
 * (`meta.korea_plan_hist_v1`), чтобы можно было откатить, если пришло лишнее. Расчёты (прогноз, темп, деньги) делает сайт из присланных вводных
 * (`frontend/src/lib/koreaPlan.ts`), сервер только проверяет форму. Формат: `docs/korea-plan.md`.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Db } from '../db/db.service.js'

const KEY = 'korea_plan_v1'
const HIST = 'korea_plan_hist_v1'
export const PLAN_KEEP = 30
/** Предел размера одного плана, байт (боевой JSON около 60 КБ). */
export const PLAN_MAX = 400_000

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
