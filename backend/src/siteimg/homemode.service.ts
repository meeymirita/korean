/**
 * Режим главной `/`: «только картинка и кнопка „Войти“». Флаг лежит в `meta.home_minimal_v1`, сама картинка это обычная подмена
 * сайта с ключом `home-solo` (`SiteImgService`, загрузка `POST /api/site-images/home-solo/file`). Читает любой посетитель (главная открыта всем).
 */
import { BadRequestException, Injectable } from '@nestjs/common'
import { Db } from '../db/db.service.js'
import { SiteImgService } from './siteimg.service.js'

export const HOME_SOLO_KEY = 'home-solo'
const META = 'home_minimal_v1'

export interface HomeMode {
  /** включён ли режим */
  minimal: boolean
  /** загруженная картинка; пусто: показывается исходная картинка главной */
  src: string
}

@Injectable()
export class HomeModeService {
  constructor(
    private readonly db: Db,
    private readonly images: SiteImgService,
  ) {}

  async get(): Promise<HomeMode> {
    const minimal = (await this.db.getMeta(META)) === '1'
    const src = (await this.images.list()).items[HOME_SOLO_KEY]?.src ?? ''
    return { minimal, src }
  }

  async set(body: unknown): Promise<HomeMode> {
    const minimal = (body as { minimal?: unknown } | null)?.minimal
    if (typeof minimal !== 'boolean') throw new BadRequestException({ error: 'invalid home mode' })
    await this.db.setMeta(META, minimal ? '1' : '0')
    return this.get()
  }
}
