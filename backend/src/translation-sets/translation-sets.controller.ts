import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { TranslationSetsService } from './translation-sets.service.js'

/**
 * /api/translation-sets: раздел «Перевод по грамматикам», только для владельца.
 * Токен Claude (чтение) видит список, набор и ключ с корейскими ответами; проверку (`POST :id/review`) шлёт токен с записью.
 */
@Owner()
@Controller('translation-sets')
export class TranslationSetsController {
  constructor(private readonly sets: TranslationSetsService) {}

  /** Пройденные грамматики с числом предложений по уровням. */
  @Get('pool')
  @InboxRead()
  grammars() {
    return this.sets.grammars()
  }

  /** Русские предложения одной грамматики и уровня (без корейского). */
  @Get('pool/sentences')
  sentences(@Query('grammar') grammar: string, @Query('level') level: string) {
    return this.sets.sentences(grammar, level)
  }

  @Get('stats')
  stats() {
    return this.sets.stats()
  }

  @Get()
  @InboxRead()
  list() {
    return this.sets.list()
  }

  @Post()
  create(@Body() body: unknown) {
    return this.sets.create(body)
  }

  @Get(':id')
  @InboxRead()
  get(@Param('id') id: string) {
    return this.sets.get(id)
  }

  /** Набор с корейскими ответами: ключ для проверки. */
  @Get(':id/key')
  @InboxRead()
  key(@Param('id') id: string) {
    return this.sets.get(id, true)
  }

  @Post(':id/review')
  @InboxWrite()
  review(@Param('id') id: string, @Body() body: unknown) {
    return this.sets.review(id, body)
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.sets.remove(id)
  }
}
