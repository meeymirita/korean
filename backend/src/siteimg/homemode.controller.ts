import { Body, Controller, Get, Header, Put } from '@nestjs/common'
import { Owner, Public } from '../auth/auth.js'
import { HomeModeService } from './homemode.service.js'

/** /api/home-mode: режим главной «одна картинка и кнопка Войти». Читать может любой посетитель, менять только владелец. */
@Controller('home-mode')
export class HomeModeController {
  constructor(private readonly mode: HomeModeService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'no-cache')
  get() {
    return this.mode.get()
  }

  @Owner()
  @Put()
  set(@Body() body: unknown) {
    return this.mode.set(body)
  }
}
