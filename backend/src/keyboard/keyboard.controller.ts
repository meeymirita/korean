import { Body, Controller, Delete, Get, Post, Put } from '@nestjs/common'
import { Owner } from '../auth/auth.js'
import { KeyboardService } from './keyboard.service.js'

/** /api/keyboard-stats: статистика тренажёра «Печать на корейском» (только владельцу). */
@Owner()
@Controller('keyboard-stats')
export class KeyboardController {
  constructor(private readonly kb: KeyboardService) {}

  @Get()
  get() {
    return this.kb.get()
  }

  /** `{ round, keys }`: законченный раунд и счётчики клавиш за него */
  @Post()
  add(@Body() body: unknown) {
    return this.kb.add(body)
  }

  /** Разовый перенос накопленного в браузере, пока на сервере пусто */
  @Put()
  migrate(@Body() body: unknown) {
    return this.kb.migrate(body)
  }

  @Delete()
  reset() {
    return this.kb.reset()
  }
}
