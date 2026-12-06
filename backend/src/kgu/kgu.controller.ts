import { BadRequestException, Controller, Get, Header, NotFoundException, Param, Put, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { memoryStorage } from 'multer'
import sharp from 'sharp'
import { Owner } from '../auth/auth.js'
import { KGU_DIR, MAX_SITE_IMAGE } from '../config.js'
import { sniff } from '../images/images.service.js'

/** номер страницы книги: 1…999 */
const PAGE = /^[1-9]\d{0,2}$/
/** ширина страницы после загрузки: хватает, чтобы читать мелкий текст */
const WIDTH = 1100

/**
 * /api/kgu: страницы купленного учебника Korean Grammar in Use (`/korean/kgu`). Картинки лежат в `DATA_DIR/kgu/<номер страницы книги>.webp`
 * и не попадают в git; смотреть и загружать может только владелец (`<img>` токен не шлёт, сайт берёт страницы запросом с заголовком).
 */
@Controller('kgu')
export class KguController {
  /** GET /api/kgu/pages: номера страниц, которые загружены. */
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
    const pages = names.filter(n => n.endsWith('.webp') && PAGE.test(n.slice(0, -5))).map(n => Number(n.slice(0, -5))).sort((a, b) => a - b)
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
    } catch {
      throw new NotFoundException({ error: 'not found' })
    }
    return new StreamableFile(createReadStream(file), { type: 'image/webp' })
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
