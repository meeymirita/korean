import { Body, Controller, Delete, Get, Header, Param, Patch, Post, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { createReadStream } from 'node:fs'
import { memoryStorage } from 'multer'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { MAX_IMAGE } from '../config.js'
import { ImagesService } from './images.service.js'
import { ApiOperation } from '@nestjs/swagger'

/**
 * /api/inbox-pics: картинки во «Входящих» → «Грамматика» (фото страниц, заметки, объяснения) с описанием и статусом new / added.
 * Читать и добавлять может владелец или его временный токен для Claude (как слова и материалы); править и удалять только владелец.
 * Работает только с картинками назначения `grammar`, остальные картинки сайта по этим адресам не видны.
 */
@Controller('inbox-pics')
export class InboxPicsController {
  constructor(private readonly images: ImagesService) {}

  @ApiOperation({ summary: 'Картинки из тетрадей (Входящие)' })
  @Get()
  @Owner()
  @InboxRead()
  list() {
    return this.images.list('grammar')
  }

  /** Загрузка: multipart/form-data, поле file и необязательные description (до 1000 знаков) и status (new по умолчанию | added). */
  @ApiOperation({ summary: 'Загрузить картинку во Входящие' })
  @Post()
  @Owner()
  @InboxWrite()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_IMAGE, files: 1, fields: 4, fieldSize: 4096, parts: 5, headerPairs: 30 } }))
  add(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: { description?: unknown; status?: unknown }) {
    return this.images.add(file, '', body?.description, 'grammar', undefined, body?.status)
  }

  @ApiOperation({ summary: 'Файл картинки' })
  @Get(':id/file')
  @Owner()
  @InboxRead()
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('id') id: string) {
    const f = await this.images.open(id, 'file', 'grammar')
    return new StreamableFile(createReadStream(f.path), { type: f.mime })
  }

  @ApiOperation({ summary: 'Миниатюра картинки' })
  @Get(':id/thumb')
  @Owner()
  @InboxRead()
  @Header('Cache-Control', 'private, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  async thumb(@Param('id') id: string) {
    const f = await this.images.open(id, 'thumb', 'grammar')
    return new StreamableFile(createReadStream(f.path), { type: f.mime })
  }

  /** Описание и/или статус: `{ description?, status?: 'new' | 'added' }`. */
  @ApiOperation({ summary: 'Описание и статус картинки' })
  @Patch(':id')
  @Owner()
  async update(@Param('id') id: string, @Body() body: { description?: unknown; status?: unknown }) {
    await this.images.ensureKind(id, 'grammar')
    return this.images.update(id, { description: body?.description, status: body?.status })
  }

  @ApiOperation({ summary: 'Удалить картинку' })
  @Delete(':id')
  @Owner()
  async remove(@Param('id') id: string) {
    await this.images.ensureKind(id, 'grammar')
    return this.images.remove(id)
  }
}
