import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, Req, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import type { Request } from 'express'
import { FileInterceptor } from '@nestjs/platform-express'
import { createReadStream } from 'node:fs'
import { memoryStorage } from 'multer'
import { Owner } from '../auth/auth.js'
import { ConfirmService } from '../auth/confirm.service.js'
import { MAX_IMAGE } from '../config.js'
import { ImagesService } from './images.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** /api/images: картинки только для владельца. Файлы отдаются по токену (сайт запрашивает их с заголовком и показывает через blob). */
@Owner()
@Controller('images')
export class ImagesController {
  constructor(private readonly images: ImagesService, private readonly confirm: ConfirmService) {}

  @ApiOperation({ summary: 'Список картинок' })
  @Get()
  /** ?kind=gallery (по умолчанию) | note | cover */
  list(@Query('kind') kind?: string) {
    return this.images.list(kind)
  }

  /** Загрузка: multipart/form-data, поле file (до 50 МБ) и необязательные поля caption, description и kind (gallery / note / cover). */
  @ApiOperation({ summary: 'Загрузить картинку (multipart, поле file)' })
  @Post()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_IMAGE, files: 1, fields: 5, fieldSize: 4096, parts: 7, headerPairs: 30 } }))
  add(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: { caption?: unknown; description?: unknown; kind?: unknown; tags?: unknown }) {
    return this.images.add(file, body?.caption, body?.description, body?.kind, body?.tags)
  }

  /** Свой порядок «Картинок»: `{ ids: [...] }` сверху вниз. Объявлен до `:id`, чтобы `order` не принимался за id. */
  @ApiOperation({ summary: 'Сохранить порядок картинок' })
  @Put('order')
  order(@Body() body: { ids?: unknown }) {
    return this.images.reorder(body?.ids)
  }

  /** Корзина «Картинок» (30 дней). */
  @ApiOperation({ summary: 'Корзина картинок' })
  @Get('trash')
  trash() {
    return this.images.trash()
  }

  @ApiOperation({ summary: 'Файл картинки' })
  @Get(':id/file')
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('id') id: string) {
    const f = await this.images.open(id, 'file')
    return new StreamableFile(createReadStream(f.path), { type: f.mime })
  }

  @ApiOperation({ summary: 'Миниатюра картинки' })
  @Get(':id/thumb')
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async thumb(@Param('id') id: string) {
    const f = await this.images.open(id, 'thumb')
    return new StreamableFile(createReadStream(f.path), { type: f.mime })
  }

  @ApiOperation({ summary: 'Изменить подпись, описание и назначение' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() body: { caption?: unknown; description?: unknown; tags?: unknown }) {
    return this.images.update(id, body)
  }

  /** Картинка «Картинок» уходит в корзину (файлы остаются); вложение заметки и обложка стираются сразу. */
  @ApiOperation({ summary: 'Убрать картинку в корзину' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.images.remove(id)
  }

  @ApiOperation({ summary: 'Вернуть картинку из корзины' })
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string) {
    return this.images.restore(id)
  }

  /** Удалить из корзины насовсем (стираются файлы и копия на Диске): только с повторным токеном (X-Confirm-Token). */
  @ApiOperation({ summary: 'Удалить картинку насовсем (нужен X-Confirm-Token)' })
  @Delete(':id/permanent')
  async purge(@Req() req: Request, @Param('id') id: string) {
    await this.confirm.require(req)
    return this.images.purge(id)
  }
}
