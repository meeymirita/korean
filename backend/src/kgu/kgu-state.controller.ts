import { Body, Controller, Get, Header, Put } from '@nestjs/common'
import { Owner } from '../auth/auth.js'
import { KguStateService } from './kgu-state.service.js'

/** /api/kgu/state: отметки «пройдено» и история закрепления тем учебника (только владельцу). */
@Owner()
@Controller('kgu/state')
export class KguStateController {
  constructor(private readonly state: KguStateService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  get() {
    return this.state.get()
  }

  @Put()
  set(@Body() body: unknown) {
    return this.state.set(body)
  }
}
