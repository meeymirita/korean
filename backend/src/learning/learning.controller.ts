import { Controller, Get } from '@nestjs/common'
import { InboxRead, Owner } from '../auth/auth.js'
import { LearningService } from './learning.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** /api/learning: краткая сводка об обучении. Читает владелец или его временный токен для Claude (любой: чтение или запись). */
@Controller('learning')
@Owner()
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @ApiOperation({ summary: 'Краткая сводка обучения: пройденное, слова, серия дней, итоги' })
  @Get()
  @InboxRead()
  summary() {
    return this.learning.summary()
  }
}
