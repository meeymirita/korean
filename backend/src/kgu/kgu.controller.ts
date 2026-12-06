import { BadGatewayException, BadRequestException, Controller, Get, Header, NotFoundException, Param, Put, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { mkdir, readdir, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { memoryStorage } from 'multer'
import sharp from 'sharp'
import { Owner } from '../auth/auth.js'
import { KGU_DIR, MAX_SITE_IMAGE } from '../config.js'
import { sniff } from '../images/images.service.js'
import { logError } from '../log.js'
import { DISK_DIRS, YaDiskService } from '../yadisk/yadisk.service.js'

/** номер страницы книги: 1…999 */
const PAGE = /^[1-9]\d{0,2}$/
/** ширина страницы после загрузки: хватает, чтобы читать мелкий текст */
const WIDTH = 1100

/**
 * /api/kgu: страницы купленного учебника Korean Grammar in Use (`/korean/kgu`). Картинки `<номер страницы книги>.webp` лежат на Яндекс.Диске
 * в папке `korean_kgu` (владелец загружает папку целиком) и/или в `DATA_DIR/kgu` (локально и загрузка скриптом); в git их нет.
 * Смотреть и загружать может только владелец; `<img>` токен не шлёт, сайт берёт страницы запросом с заголовком, а сервер отдаёт файл сам (не перенаправлением).
 */
@Controller('kgu')
export class KguController {
  constructor(private readonly disk: YaDiskService) {}

  /** какие страницы лежат на Диске: список папки сервер помнит минуту */
  private remote: { pages: number[]; at: number } | null = null

  private async diskPages(): Promise<number[]> {
    if (!this.disk.configured()) return []
    if (this.remote && Date.now() - this.remote.at < 60_000) return this.remote.pages
    try {
      const items = await this.disk.list(DISK_DIRS.kgu)
      const pages = items.filter(i => i.type === 'file' && i.name.endsWith('.webp') && PAGE.test(i.name.slice(0, -5))).map(i => Number(i.name.slice(0, -5)))
      this.remote = { pages, at: Date.now() }
      return pages
    } catch (e) {
      logError('kgu', e)
      return this.remote?.pages ?? []
    }
  }

  /** GET /api/kgu/pages: номера страниц, которые загружены (локально и на Диске). */
  @Owner()
  @Get('pages')
  @Header('Cache-Control', 'no-store')
  async list() {
    let names: string[] = []
    try {
      names = await readdir(KGU_DIR)
    } catch {
      /* папки ещё нет: страниц нет */
    }
    const local = names.filter(n => n.endsWith('.webp') && PAGE.test(n.slice(0, -5))).map(n => Number(n.slice(0, -5)))
    const pages = [...new Set([...local, ...(await this.diskPages())])].sort((a, b) => a - b)
    return { pages }
  }

  /** GET /api/kgu/pages/39: картинка страницы. */
  @Owner()
  @Get('pages/:n')
  @Header('Cache-Control', 'private, max-age=3600')
  @Header('X-Content-Type-Options', 'nosniff')
  async page(@Param('n') n: string) {
    if (!PAGE.test(n)) throw new NotFoundException({ error: 'not found' })
    const file = path.join(KGU_DIR, `${n}.webp`)
    try {
      await stat(file)
      return new StreamableFile(createReadStream(file), { type: 'image/webp' })
    } catch {
      /* локального файла нет: ищем на Диске */
    }
    if (!this.disk.configured()) throw new NotFoundException({ error: 'not found' })
    const remote = `${DISK_DIRS.kgu}/${n}.webp`
    // 404 только когда файла на Диске правда нет; лимит запросов, таймаут и сбой Диска это 502, сайт тогда повторит
    let missing = false
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(await (attempt ? this.disk.cachedLink(remote, true) : this.disk.cachedLink(remote)), { signal: AbortSignal.timeout(30_000) })
        if (res.status === 404) {
          missing = true
          throw new Error('disk 404')
        }
        if (!res.ok || !res.body) throw new Error(`disk ${res.status}`)
        return new StreamableFile(Readable.fromWeb(res.body as never), { type: 'image/webp' })
      } catch (e) {
        this.disk.forgetLink(remote)
        if (missing || /файла нет/.test(String((e as Error).message))) throw new NotFoundException({ error: 'not found' })
        if (attempt > 0) logError('kgu', e)
      }
    }
    throw new BadGatewayException({ error: 'disk unavailable' })
  }

  /** PUT /api/kgu/pages/39: загрузка или замена страницы (`scripts/kgu-pages.mjs`); сжимается до ширины 1100, хранится как webp. */
  @Owner()
  @Put('pages/:n')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_SITE_IMAGE, files: 1, fields: 0, parts: 2 } }))
  async upload(@Param('n') n: string, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!PAGE.test(n)) throw new BadRequestException({ error: 'bad page' })
    if (!file) throw new BadRequestException({ error: 'no file' })
    if (!sniff(file.buffer)) throw new BadRequestException({ error: 'not an image' })
    let out: Buffer
    try {
      out = await sharp(file.buffer, { failOn: 'error', limitInputPixels: 80_000_000 }).resize({ width: WIDTH, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    } catch {
      throw new BadRequestException({ error: 'bad image' })
    }
    await mkdir(KGU_DIR, { recursive: true })
    const target = path.join(KGU_DIR, `${n}.webp`)
    const tmp = `${target}.tmp`
    await writeFile(tmp, out)
    await rename(tmp, target)
    return { page: Number(n), size: out.length }
  }
}
