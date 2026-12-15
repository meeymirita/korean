import { Body, Controller, Delete, Get, Header, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { memoryStorage } from 'multer'
import { Owner, Public } from '../auth/auth.js'
import { MAX_SITE_IMAGE } from '../config.js'
import { HomeModeService } from './homemode.service.js'

/** /api/home-mode: стена из картинок на главной `/`. Читать может любой посетитель, менять только владелец. */
@Controller('home-mode')
export class HomeModeController {
  constructor(private readonly mode: HomeModeService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'no-cache')
  get() {
    return this.mode.get()
  }

  /** `{ minimal?, order? }`: включить или выключить режим, поменять порядок картинок */
  @Owner()
  @Put()
  set(@Body() body: unknown) {
    return this.mode.set(body)
  }

  @Owner()
  @Post('images')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_SITE_IMAGE, files: 1, fields: 0, parts: 2 } }))
  add(@UploadedFile() file: Express.Multer.File | undefined) {
    return this.mode.add(file)
  }

  @Owner()
  @Delete('images/:id')
  remove(@Param('id') id: string) {
    return this.mode.remove(id)
  }
}
