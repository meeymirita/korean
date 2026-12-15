/**
 * Надпись на стене главной `/`: текст, размер, шрифт, жирность, цвет, плашка и место (сетка 3×3).
 * Хранится одной записью `meta.home_text_v1`; чистые функции без базы, их проверяет `test/walltext.spec.ts`.
 */
import { BadRequestException } from '@nestjs/common'

export const TEXT_MAX = 300
/** Размер в сотых долях меньшей стороны блока, как на сайте (`cqmin`): от мелкого до огромного */
export const SIZE_MIN = 2
export const SIZE_MAX = 24
export const FONTS = ['sans', 'ko', 'serif'] as const
export const COLORS = ['dark', 'light'] as const
export const POSITIONS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'] as const

export interface WallText {
  text: string
  size: number
  font: (typeof FONTS)[number]
  bold: boolean
  color: (typeof COLORS)[number]
  plate: boolean
  pos: (typeof POSITIONS)[number]
}

export const DEFAULT_TEXT: WallText = { text: '', size: 7, font: 'sans', bold: true, color: 'dark', plate: true, pos: 'mc' }

/** Прежние размеры «мелкий / средний / крупный» (до ползунка) */
const LEGACY_SIZE: Record<string, number> = { s: 4.2, m: 7, l: 11 }

const one = <T extends string>(list: readonly T[], v: unknown): T | undefined => list.find(x => x === v)
const clampSize = (v: number) => Math.round(Math.min(SIZE_MAX, Math.max(SIZE_MIN, v)) * 2) / 2

/** Читает сохранённое: любой мусор заменяется значениями по умолчанию */
export function parseText(raw: string | undefined): WallText {
  try {
    const t = JSON.parse(raw ?? 'null') as Record<string, unknown> | null
    const size = typeof t?.size === 'number' && Number.isFinite(t.size) ? clampSize(t.size) : typeof t?.size === 'string' ? (LEGACY_SIZE[t.size] ?? DEFAULT_TEXT.size) : DEFAULT_TEXT.size
    return {
      text: typeof t?.text === 'string' ? t.text.slice(0, TEXT_MAX) : '',
      size,
      font: one(FONTS, t?.font) ?? DEFAULT_TEXT.font,
      bold: typeof t?.bold === 'boolean' ? t.bold : DEFAULT_TEXT.bold,
      color: one(COLORS, t?.color) ?? DEFAULT_TEXT.color,
      plate: typeof t?.plate === 'boolean' ? t.plate : DEFAULT_TEXT.plate,
      pos: one(POSITIONS, t?.pos) ?? DEFAULT_TEXT.pos,
    }
  } catch {
    return { ...DEFAULT_TEXT }
  }
}

const KEYS = ['text', 'size', 'font', 'bold', 'color', 'plate', 'pos'] as const
const bad = (error: string) => new BadRequestException({ error })

/** Присланные поля надписи поверх прежних; `null`, если в запросе про надпись ничего нет. Неверное значение даёт 400. */
export function mergeText(prev: WallText, body: Record<string, unknown>): WallText | null {
  if (!KEYS.some(k => body[k] !== undefined)) return null
  const out = { ...prev }
  if (body.text !== undefined) {
    if (typeof body.text !== 'string' || body.text.length > TEXT_MAX) throw bad('invalid text')
    out.text = body.text
  }
  if (body.size !== undefined) {
    if (typeof body.size !== 'number' || !Number.isFinite(body.size) || body.size < SIZE_MIN || body.size > SIZE_MAX) throw bad('invalid size')
    out.size = clampSize(body.size)
  }
  if (body.font !== undefined) out.font = one(FONTS, body.font) ?? (() => { throw bad('invalid font') })()
  if (body.color !== undefined) out.color = one(COLORS, body.color) ?? (() => { throw bad('invalid color') })()
  if (body.pos !== undefined) out.pos = one(POSITIONS, body.pos) ?? (() => { throw bad('invalid position') })()
  for (const k of ['bold', 'plate'] as const) {
    if (body[k] === undefined) continue
    if (typeof body[k] !== 'boolean') throw bad(`invalid ${k}`)
    out[k] = body[k]
  }
  return out
}
