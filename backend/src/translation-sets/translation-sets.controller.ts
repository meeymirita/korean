import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { TranslationSetsService } from './translation-sets.service.js'
import { ApiOperation } from '@nestjs/swagger'

/**
 * /api/translation-sets: раздел «Перевод по грамматикам», только для владельца.
 * Токен Claude (чтение) видит список, набор и ключ с корейскими ответами; проверку (`POST :id/review`) шлёт токен с записью.
 */
@Owner()
@Controller('translation-sets')
export class TranslationSetsController {
  constructor(private readonly sets: TranslationSetsService) {}

  /** Пройденные грамматики с числом предложений по уровням. */
  @ApiOperation({ summary: 'Пройденные грамматики и число предложений по уровням' })
  @Get('pool')
  @InboxRead()
  grammars() {
    return this.sets.grammars()
  }

  /** Русские предложения одной грамматики и уровня (без корейского). */
  @ApiOperation({ summary: 'Русские предложения грамматики и уровня' })
  @Get('pool/sentences')
  sentences(@Query('grammar') grammar: string, @Query('level') level: string) {
    return this.sets.sentences(grammar, level)
  }

  /** Случайный набор из всех свободных предложений (`?count=15`, не больше 50): русские предложения с грамматикой и уровнем. */
  @ApiOperation({ summary: 'Случайный набор из всех свободных предложений' })
  @Get('random')
  random(@Query('count') count?: string) {
    return this.sets.random(count)
  }

  @ApiOperation({ summary: 'Итоги проверок по грамматике и уровню' })
  @Get('stats')
  stats() {
    return this.sets.stats()
  }

  /** Список наборов; `?status=done` — выполненные и ждущие проверки. */
  @ApiOperation({ summary: 'Список наборов (status=done: ждут проверки)' })
  @Get()
  @InboxRead()
  list(@Query('status') status?: string) {
    return this.sets.list(status)
  }

  @ApiOperation({ summary: 'Взять предложения в набор' })
  @Post()
  create(@Body() body: unknown) {
    return this.sets.create(body)
  }

  @ApiOperation({ summary: 'Набор без корейских ответов' })
  @Get(':id')
  @InboxRead()
  get(@Param('id') id: string) {
    return this.sets.get(id)
  }

  /** Набор с корейскими ответами: ключ для проверки. */
  @ApiOperation({ summary: 'Набор с корейскими ответами: ключ для проверки' })
  @Get(':id/key')
  @InboxRead()
  key(@Param('id') id: string) {
    return this.sets.get(id, true)
  }

  /** Отметка «выполнено» / «вернуть в работу» (только владелец). */
  @ApiOperation({ summary: 'Отметить набор выполненным или вернуть в работу' })
  @Patch(':id')
  setStatus(@Param('id') id: string, @Body() body: unknown) {
    return this.sets.setStatus(id, body)
  }

  @ApiOperation({ summary: 'Записать проверку набора' })
  @Post(':id/review')
  @InboxWrite()
  review(@Param('id') id: string, @Body() body: unknown) {
    return this.sets.review(id, body)
  }

  @ApiOperation({ summary: 'Удалить набор' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.sets.remove(id)
  }
}
