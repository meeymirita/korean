import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common'
import { InboxRead, InboxWrite, Owner } from '../auth/auth.js'
import { NewWordsService } from './newwords.service.js'
import { ApiOperation } from '@nestjs/swagger'

/** /api/new-words: только владелец (гостю 403, ничего не сохраняется). */
@Controller('new-words')
@Owner()
export class NewWordsController {
  constructor(private readonly words: NewWordsService) {}

  @ApiOperation({ summary: 'Записанные слова (Входящие)' })
  @Get()
  @InboxRead()
  list() {
    return this.words.list()
  }

  /** Временный токен (10 минут): владелец отдаёт его Claude. Тело `{ "write": true }` добавляет право записи во входящие. Создать и отозвать может только владелец. */
  @ApiOperation({ summary: 'Временный токен для Claude: чтение 10 минут, запись 60' })
  @Post('token')
  @HttpCode(200)
  createToken(@Body() body: { write?: unknown } | undefined) {
    return this.words.createToken(body?.write === true)
  }

  @ApiOperation({ summary: 'Отозвать временный токен' })
  @Delete('token')
  revokeToken() {
    return this.words.revokeToken()
  }

  @ApiOperation({ summary: 'Добавить слово во Входящие' })
  @Post()
  @InboxWrite()
  add(@Body() body: unknown) {
    return this.words.add(body)
  }

  @ApiOperation({ summary: 'Изменить слово' })
  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown) {
    return this.words.update(id, body)
  }

  @ApiOperation({ summary: 'Сменить статус слова' })
  @Patch(':id')
  status(@Param('id') id: string, @Body() body: unknown) {
    return this.words.setStatus(id, body)
  }

  @ApiOperation({ summary: 'Удалить слово' })
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.words.remove(id)
  }
}
