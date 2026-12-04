import { Controller, Get, Header, Param, ParseIntPipe, Query, Req } from '@nestjs/common'
import type { Request } from 'express'
import { Owner } from '../auth/auth.js'
import { OpsReportService } from './ops-report.service.js'
import { OpsService } from './ops.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** Состояние инфраструктуры и журналы контейнеров; доступ только владельцу. */
@Owner()
@Controller('ops')
export class OpsController {
  constructor(
    private readonly ops: OpsService,
    private readonly report: OpsReportService,
  ) {}

  /** GET /api/ops/report — состояние, нагрузка, ошибки и копии одним markdown-текстом, чтобы переслать и разобраться, что не работало. */
  @ApiOperation({ summary: 'Отчёт о состоянии сервера одним markdown-текстом' })
  @Get('report')
  @Header('Content-Type', 'text/markdown; charset=utf-8')
  reportText(@Req() req: Request) { return this.report.build(!!req.headers['x-forwarded-for']) }

  /** GET /api/ops/services — статусы контейнеров текущего Compose-проекта. */
  @ApiOperation({ summary: 'Статусы контейнеров' })
  @Get('services')
  services(@Req() req: Request) { return this.ops.services(!!req.headers['x-forwarded-for']) }

  /** GET /api/ops/logs/:service?tail=100 — stdout/stderr выбранного сервиса. */
  @ApiOperation({ summary: 'Журнал выбранного сервиса (tail)' })
  @Get('logs/:service')
  logs(@Param('service') service: string, @Query('tail', new ParseIntPipe({ optional: true })) tail?: number) {
    return this.ops.logs(service, tail)
  }
}
