/**
 * Режим главной `/`: «стена из картинок и кнопка „Войти“». Флаг лежит в `meta.home_minimal_v1`, список картинок по порядку в `meta.home_wall_v1`.
 * Сами картинки это подмены сайта с ключом `wall-<id>` (`SiteImgService`: сжатие до 1600 px, webp, файлы в `data/site`).
 * Читает любой посетитель (главная открыта всем), меняет только владелец.
 */
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { Db } from '../db/db.service.js'
import { SiteImgService } from './siteimg.service.js'
import { mergeText, parseText, type WallText } from './walltext.js'

const FLAG = 'home_minimal_v1'
const WALL = 'home_wall_v1'
const TEXT = 'home_text_v1'
/** Сколько картинок на стене: больше не нужно, страница грузится быстро */
export const WALL_MAX = 200
/** Сторона лёгкого превью: на стене из многих картинок каждая клетка маленькая, полный размер не нужен */
const THUMB = 640
const ID = /^[a-f0-9]{8}$/

/** Картинка стены: размеры нужны сайту, чтобы сложить стену без зазоров ещё до загрузки файлов */
export interface WallItem {
  id: string
  w: number
  h: number
}
export interface HomeMode extends WallText {
  /** включён ли режим */
  minimal: boolean
  /** картинки по порядку; `src` адрес файла, `thumb` адрес лёгкого превью */
  items: (WallItem & { src: string; thumb: string })[]
}

const keyOf = (id: string) => `wall-${id}`
const thumbOf = (id: string) => `wallt-${id}`

@Injectable()
export class HomeModeService {
  constructor(
    private readonly db: Db,
    private readonly images: SiteImgService,
  ) {}

  private async read(): Promise<WallItem[]> {
    const raw = await this.db.getMeta(WALL)
    if (!raw) return []
    try {
      const list = JSON.parse(raw) as WallItem[]
      return Array.isArray(list) ? list.filter(x => ID.test(String(x?.id)) && x.w > 0 && x.h > 0) : []
    } catch {
      return []
    }
  }

  private async write(items: WallItem[]) {
    await this.db.setMeta(WALL, JSON.stringify(items))
  }

  async get(): Promise<HomeMode> {
    const minimal = (await this.db.getMeta(FLAG)) === '1'
    const text = parseText(await this.db.getMeta(TEXT))
    const src = (await this.images.list()).items
    return {
      minimal,
      ...text,
      items: (await this.read()).flatMap(it => {
        const full = src[keyOf(it.id)]?.src
        return full ? [{ ...it, src: full, thumb: src[thumbOf(it.id)]?.src || full }] : []
      }),
    }
  }

  /**
   * `{ minimal?, order?, text?, size?, font?, bold?, color?, plate?, pos? }`: порядок должен быть перестановкой уже загруженных картинок,
   * поля надписи описаны в `walltext.ts` (неверное значение даёт 400, пустой текст убирает надпись).
   */
  async set(body: unknown): Promise<HomeMode> {
    const b = (body ?? {}) as Record<string, unknown>
    const text = mergeText(parseText(await this.db.getMeta(TEXT)), b)
    if (b.minimal === undefined && b.order === undefined && !text) throw new BadRequestException({ error: 'invalid home mode' })
    if (b.minimal !== undefined && typeof b.minimal !== 'boolean') throw new BadRequestException({ error: 'invalid home mode' })
    if (b.order !== undefined) {
      const cur = await this.read()
      const order = b.order
      if (!Array.isArray(order) || order.length !== cur.length || new Set(order).size !== order.length || !order.every(id => cur.some(c => c.id === id))) throw new BadRequestException({ error: 'invalid order' })
      await this.write((order as string[]).map(id => cur.find(c => c.id === id)!))
    }
    if (text) await this.db.setMeta(TEXT, JSON.stringify(text))
    if (typeof b.minimal === 'boolean') await this.db.setMeta(FLAG, b.minimal ? '1' : '0')
    return this.get()
  }

  /** Новая картинка в конец стены */
  async add(file: Express.Multer.File | undefined): Promise<HomeMode> {
    const cur = await this.read()
    if (cur.length >= WALL_MAX) throw new BadRequestException({ error: 'too many images' })
    const id = randomBytes(4).toString('hex')
    await this.images.setFile(keyOf(id), file)
    await this.images.setFile(thumbOf(id), file, THUMB)
    const f = await this.images.open(keyOf(id))
    const m = await sharp(f.path).metadata()
    await this.write([...cur, { id, w: m.width ?? 1, h: m.height ?? 1 }])
    return this.get()
  }

  async remove(id: string): Promise<HomeMode> {
    const cur = await this.read()
    if (!ID.test(id) || !cur.some(c => c.id === id)) throw new NotFoundException({ error: 'not found' })
    await this.images.remove(keyOf(id)).catch(() => undefined)
    await this.images.remove(thumbOf(id)).catch(() => undefined)
    await this.write(cur.filter(c => c.id !== id))
    return this.get()
  }
}
