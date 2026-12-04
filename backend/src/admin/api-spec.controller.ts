import { Controller, Get, ServiceUnavailableException } from '@nestjs/common'
import { ApiExcludeController } from '@nestjs/swagger'
import { Owner } from '../auth/auth.js'
import { getFullSpec } from '../api-docs.js'

/**
 * GET /api/spec: полное описание API (OpenAPI, все маршруты) только владельцу. Его читает страница /api/v1/docs/full
 * с токеном или сеансом сайта; без входа ответ 401, гостю 403.
 */
@ApiExcludeController()
@Owner()
@Controller('spec')
export class ApiSpecController {
  @Get()
  spec() {
    const doc = getFullSpec()
    if (!doc) throw new ServiceUnavailableException({ error: 'docs not ready' })
    return doc
  }
}
