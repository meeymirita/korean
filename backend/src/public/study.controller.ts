import { Controller, Get, Header } from '@nestjs/common'
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger'
import { Public } from '../auth/auth.js'
import { rulesDocument } from './rules.js'
import { STUDY_GRAMMAR, STUDY_SENTENCES } from './study.data.js'

/**
 * Открытые списки для чтения (как /words.json): пройденная грамматика и все предложения сайта с переводом.
 * Данные собирает scripts/build-study-data.mjs из кода сайта; личного здесь нет, токен не нужен.
 */
@Controller('public')
export class StudyController {
  @Public()
  @ApiOperation({ summary: 'Пройденная грамматика', description: 'Карточки грамматики, которые владелец уже прошёл (подробно: примеры, ошибки, сравнения).' })
  @ApiOkResponse({ schema: { type: 'object', properties: { count: { type: 'integer', example: 42 }, grammar: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', example: 'iyo' }, ko: { type: 'string', example: '이에요 / 예요' }, ru: { type: 'string' }, section: { type: 'string' }, lesson: { type: 'string' }, about: { type: 'string' }, blocks: { type: 'array', items: { type: 'object' } } } } } } } })
  @Get('grammar')
  @Header('Content-Type', 'application/json; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=900')
  grammar() {
    return STUDY_GRAMMAR
  }

  /** Правила проверки новых предложений и переводов: читает десктопное приложение Claude перед отправкой материала. */
  @Public()
  @ApiOperation({ summary: 'Правила проверки предложений', description: 'Что пройдено, что нельзя писать, соглашения и порядок отправки материалов.' })
  @ApiOkResponse({ schema: { type: 'object', properties: { about: { type: 'string' }, level: { type: 'string' }, passed: { type: 'array', items: { type: 'string' } }, notYet: { type: 'array', items: { type: 'string' } }, forbid: { type: 'array', items: { type: 'object' } }, conventions: { type: 'array' }, traps: { type: 'array' }, workflow: { type: 'object' }, sources: { type: 'object' } } } })
  @Get('rules')
  @Header('Cache-Control', 'public, max-age=60')
  rules() {
    return rulesDocument()
  }

  @Public()
  @ApiOperation({ summary: 'Все предложения сайта', description: 'Корейские предложения с русским переводом (только из пройденного).' })
  @ApiOkResponse({ schema: { type: 'object', properties: { count: { type: 'integer', example: 3693 }, sentences: { type: 'array', items: { type: 'object', properties: { ko: { type: 'string', example: '저는 학생이에요.' }, ru: { type: 'string', example: 'Я ученик.' } } } } } } })
  @Get('sentences')
  @Header('Content-Type', 'application/json; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=900')
  sentences() {
    return STUDY_SENTENCES
  }
}
