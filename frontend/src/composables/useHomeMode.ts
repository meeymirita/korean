/**
 * Режим главной `/`: «стена из картинок и кнопка „Войти“» (`GET /api/home-mode`, меняет владелец в «Настройках»).
 * Грузится при отрисовке на сервере, поэтому посетитель сразу видит нужный вид, без мигания.
 */
/** Картинка стены: `w` и `h` нужны, чтобы сложить стену ещё до загрузки файлов */
export interface WallItem {
  id: string
  src: string
  /** лёгкое превью (на стене из многих картинок грузится оно) */
  thumb: string
  w: number
  h: number
}
export const TEXT_MAX = 300
export const SIZE_MIN = 2
export const SIZE_MAX = 24
export type WallFont = 'sans' | 'ko' | 'serif'
export type WallColor = 'dark' | 'light'
/** Место надписи на сетке 3×3: сверху / посередине / снизу и слева / по центру / справа */
export type WallPos = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br'
export const FONTS: WallFont[] = ['sans', 'ko', 'serif']
export const POSITIONS: WallPos[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']

/** Надпись на стене: текст, размер (в сотых долях меньшей стороны блока), шрифт, жирность, цвет, плашка под текстом и место */
export interface WallTextStyle {
  text: string
  size: number
  font: WallFont
  bold: boolean
  color: WallColor
  plate: boolean
  pos: WallPos
}
export const DEFAULT_TEXT: WallTextStyle = { text: '', size: 7, font: 'sans', bold: true, color: 'dark', plate: true, pos: 'mc' }

export interface HomeMode extends WallTextStyle {
  /** включён ли режим */
  minimal: boolean
  /** картинки по порядку; пусто: на главной одна картинка с Юной */
  items: WallItem[]
}

/** Ключ запроса: по нему «Настройки» просят главную перечитать режим (`refreshNuxtData`) */
export const HOME_MODE_KEY = 'home-mode'
export const OFF: HomeMode = { minimal: false, ...DEFAULT_TEXT, items: [] }

/** Приводит ответ сервера к виду `HomeMode`: мусор, чужие адреса и чужие поля отбрасываются. */
export function toHomeMode(raw: unknown): HomeMode {
  const r = raw as Record<string, unknown> | null
  const list = Array.isArray(r?.items) ? (r.items as Partial<WallItem>[]) : []
  const items = list.flatMap(it =>
    typeof it?.id === 'string' && typeof it.src === 'string' && it.src.startsWith('/api/site-images/file/') && typeof it.w === 'number' && typeof it.h === 'number' && it.w > 0 && it.h > 0
      ? [{ id: it.id, src: it.src, thumb: typeof it.thumb === 'string' && it.thumb.startsWith('/api/site-images/file/') ? it.thumb : it.src, w: it.w, h: it.h }]
      : [],
  )
  const size = typeof r?.size === 'number' && Number.isFinite(r.size) ? Math.min(SIZE_MAX, Math.max(SIZE_MIN, r.size)) : DEFAULT_TEXT.size
  return {
    minimal: r?.minimal === true,
    text: typeof r?.text === 'string' ? r.text.slice(0, TEXT_MAX) : '',
    size,
    font: FONTS.find(f => f === r?.font) ?? DEFAULT_TEXT.font,
    bold: typeof r?.bold === 'boolean' ? r.bold : DEFAULT_TEXT.bold,
    color: r?.color === 'light' ? 'light' : 'dark',
    plate: typeof r?.plate === 'boolean' ? r.plate : DEFAULT_TEXT.plate,
    pos: POSITIONS.find(p => p === r?.pos) ?? DEFAULT_TEXT.pos,
    items,
  }
}

export async function useHomeMode() {
  const config = useRuntimeConfig()
  // короткий таймаут: главная это входная дверь, она не должна ждать медленный сервер
  const { data } = await useFetch<HomeMode>('/api/home-mode', {
    key: HOME_MODE_KEY,
    baseURL: import.meta.server ? config.apiBase : undefined,
    timeout: 3_000,
    default: () => ({ ...OFF }),
    transform: toHomeMode,
  })
  return computed(() => data.value ?? OFF)
}
