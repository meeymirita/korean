import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Put, Query, Req, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common'
import type { Request, Response } from 'express'
import { FileInterceptor } from '@nestjs/platform-express'
import { ApiOperation } from '@nestjs/swagger'
import { createReadStream, statSync } from 'node:fs'
import { memoryStorage } from 'multer'
import { Owner } from '../auth/auth.js'
import { ConfirmService } from '../auth/confirm.service.js'
import { MAX_OWN_FILE } from '../config.js'
import { FilesService } from './files.service.js'

const UPLOAD = { storage: memoryStorage(), limits: { fileSize: MAX_OWN_FILE + 1, files: 1, fields: 5, fieldSize: 4096, parts: 7, headerPairs: 30 } }

/** /api/files: файлы кабинета (Word, Excel, PDF) только для владельца. Правит их браузер, каждое сохранение это новая версия. */
@Owner()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService, private readonly confirm: ConfirmService) {}

  /** Без параметров: корень (папки с числом файлов и файлы без папки). `?folder=<id>`: файлы одной папки (сайт просит их, когда папку открыли). */
  @ApiOperation({ summary: 'Список файлов: корень или одна папка (?folder=)' })
  @Get()
  list(@Query('folder') folder?: string) {
    return this.files.list(folder)
  }

  @ApiOperation({ summary: 'Создать папку' })
  @Post('folders')
  addFolder(@Body() body: { name?: unknown }) {
    return this.files.addFolder(body?.name)
  }

  @ApiOperation({ summary: 'Переименовать папку' })
  @Patch('folders/:fid')
  renameFolder(@Param('fid') fid: string, @Body() body: { name?: unknown }) {
    return this.files.renameFolder(fid, body?.name)
  }

  /** Папка удаляется, её файлы выходят в корень. */
  @ApiOperation({ summary: 'Удалить папку (файлы остаются в корне)' })
  @Delete('folders/:fid')
  removeFolder(@Param('fid') fid: string) {
    return this.files.removeFolder(fid)
  }

  /** Загрузка: multipart/form-data, поле file (docx, xlsx или pdf до 20 МБ), необязательные name и folder (id папки). */
  @ApiOperation({ summary: 'Загрузить файл (multipart, поле file)' })
  @Post()
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  add(@UploadedFile() file: Express.Multer.File | undefined, @Body() body: { name?: unknown; folder?: unknown }) {
    return this.files.add(file, body?.name, body?.folder)
  }

  @ApiOperation({ summary: 'Версии файла' })
  @Get(':id/versions')
  versions(@Param('id') id: string) {
    return this.files.versions(id)
  }

  /** Содержимое: ?v=<номер версии>, по умолчанию текущая. */
  @ApiOperation({ summary: 'Скачать файл (текущую или указанную версию)' })
  @Get(':id/file')
  @Header('X-Content-Type-Options', 'nosniff')
  async file(@Param('id') id: string, @Query('v') v: string | undefined, @Res({ passthrough: true }) res: Response) {
    const f = await this.files.open(id, v)
    // версия никогда не перезаписывается, поэтому с номером в адресе браузер может оставить файл у себя (только в его кэше); без номера всегда свежий
    res.setHeader('Cache-Control', v ? 'private, max-age=86400, immutable' : 'private, no-store')
    // Content-Length: без него прокси отдаёт файл кусками, а при обрыве браузер не может понять, что дочитал не всё
    return new StreamableFile(createReadStream(f.path), { type: f.mime, length: statSync(f.path).size })
  }

  /** Сохранить правку новой версией: multipart, поле file, base (номер открытой версии) и note (что изменено). Версия изменилась: 409. */
  @ApiOperation({ summary: 'Сохранить новую версию (multipart: file, base, note)' })
  @Put(':id')
  @UseInterceptors(FileInterceptor('file', UPLOAD))
  save(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined, @Body() body: { base?: unknown; note?: unknown }) {
    return this.files.save(id, file, body?.base, body?.note)
  }

  @ApiOperation({ summary: 'Вернуть старую версию (станет новой)' })
  @Post(':id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string, @Body() body: { n?: unknown }) {
    return this.files.restore(id, body?.n)
  }

  @ApiOperation({ summary: 'Переименовать файл и/или перенести в папку (folder пустой: в корень)' })
  @Patch(':id')
  update(@Param('id') id: string, @Body() body: { name?: unknown; folder?: unknown }) {
    return this.files.update(id, body ?? {})
  }

  /** Удалить файл со всеми версиями с сервера: только с повторным токеном (X-Confirm-Token). Копии на Яндекс.Диске остаются. */
  @ApiOperation({ summary: 'Удалить файл (нужен X-Confirm-Token)' })
  @Delete(':id')
  async remove(@Req() req: Request, @Param('id') id: string) {
    await this.confirm.require(req)
    return this.files.remove(id)
  }
}
