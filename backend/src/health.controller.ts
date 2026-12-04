import { Controller, Get, Res } from '@nestjs/common'
import type { Response } from 'express'
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger'
import { Public } from './auth/auth.js'
import { Db } from './db/db.service.js'
import { logError } from './log.js'

/** Проверка для scripts/deploy.sh: сервер жив и база читается. Наружу только ok, без подробностей. */
@Controller('health')
export class HealthController {
  constructor(private readonly db: Db) {}

  @Public()
  @ApiOperation({ summary: 'Сервер жив и база читается' })
  @ApiOkResponse({ schema: { type: 'object', properties: { ok: { type: 'boolean', example: true } } } })
  @Get()
  async health(@Res({ passthrough: true }) res: Response) {
    try {
      await (await this.db.orm()).$queryRawUnsafe('SELECT 1')
      return { ok: true }
    } catch (e) {
      logError('health: база не отвечает:', (e as Error).message)
      res.status(503)
      return { ok: false }
    }
  }
}
