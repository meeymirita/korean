import { Body, Controller, Get, Post } from '@nestjs/common'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { KoreaPlanService } from './koreaplan.service.js'

/** /api/korea-plan: план «Корея 2029–2030» одним JSON (`docs/korea-plan.md`). Читает владелец и токен входящих, присылает владелец и токен с записью. */
@Owner()
@Controller('korea-plan')
export class KoreaPlanController {
  constructor(private readonly plan: KoreaPlanService) {}

  @Get()
  @InboxRead()
  get() {
    return this.plan.get()
  }

  /** Новая версия плана целиком; прежняя остаётся в истории (до 30). */
  @Post()
  @InboxWrite()
  save(@Body() body: unknown) {
    return this.plan.save(body)
  }

  @Get('versions')
  versions() {
    return this.plan.versions()
  }

  @Post('restore')
  restore(@Body() body: { at?: number }) {
    return this.plan.restore(Number(body?.at))
  }
}
