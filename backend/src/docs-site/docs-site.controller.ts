import { BadRequestException, Controller, Get, NotFoundException, Query } from '@nestjs/common'
import { ApiOperation } from '@nestjs/swagger'
import { Owner } from '../auth/auth.js'
import { find, list, search } from './docs.js'

/** /api/docs-site: документация проекта (все .md в HTML) для страницы /korean/docs, только владельцу. */
@Owner()
@Controller('docs-site')
export class DocsSiteController {
  @ApiOperation({ summary: 'Меню документации: файлы по группам и заголовки' })
  @Get()
  menu() {
    return list()
  }

  @ApiOperation({ summary: 'Поиск по тексту всей документации (q от 2 знаков)' })
  @Get('search')
  search(@Query('q') q?: string) {
    if (q !== undefined && typeof q !== 'string') throw new BadRequestException({ error: 'q: строка' })
    return { results: search(q ?? '') }
  }

  @ApiOperation({ summary: 'Один файл документации в HTML (id, например data или trainers/bread-game)' })
  @Get('doc')
  doc(@Query('id') id?: string) {
    const d = typeof id === 'string' ? find(id) : null
    if (!d) throw new NotFoundException({ error: 'not found' })
    return d
  }
}
