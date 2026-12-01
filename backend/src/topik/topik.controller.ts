import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, Res } from '@nestjs/common'
import type { Response } from 'express'
import { Owner, Public } from '../auth/auth.js'
import { TOKEN } from '../config.js'
import { verifySigned } from '../music/music.util.js'
import { TopikExamsService } from './exams.service.js'
import { TopikService } from './topik.service.js'

/** /api/topik: результаты теста слов и пробников «Прогноза TOPIK I» (только владельцу) и настоящие варианты экзамена. */
@Owner()
@Controller('topik')
export class TopikController {
  constructor(
    private readonly topik: TopikService,
    private readonly exams: TopikExamsService,
  ) {}

  @Get()
  get() {
    return this.topik.get()
  }

  @Put()
  set(@Body() body: unknown) {
    return this.topik.set(body)
  }

  /** Варианты экзамена (без ключа). */
  @Get('exams')
  list() {
    return this.exams.list()
  }

  @Get('exams/:id')
  open(@Param('id') id: string) {
    return this.exams.open(id)
  }

  /** Верные ответы: сайт просит их после окончания попытки (для разбора и истории). */
  @Get('exams/:id/key')
  key(@Param('id') id: string) {
    return this.exams.key(id)
  }

  /** Страница и звук по подписанной ссылке (`<img>` и `<audio>` не шлют токен); звук отдаётся с перемоткой. */
  @Public()
  @Get('exams/:id/f/:name')
  file(@Param('id') id: string, @Param('name') name: string, @Query('e') e: string, @Query('s') s: string, @Res() res: Response) {
    if (!verifySigned(`/api/topik/exams/${id}/f/${name}`, e, s, TOKEN)) return void res.status(403).json({ error: 'forbidden' })
    const f = this.exams.file(id, name)
    if (!f) return void res.status(404).json({ error: 'not found' })
    res.setHeader('Cache-Control', 'private, max-age=3600')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.sendFile(f, { acceptRanges: true })
  }

  @Get('attempts')
  attempts() {
    return this.exams.attempts().then(attempts => ({ attempts }))
  }

  /** Закончить попытку: `{ exam, la[30], lt[30], r[40], seconds }` (0 = не отвечено); сервер считает баллы и отдаёт ключ. */
  @Post('attempts')
  @HttpCode(200)
  submit(@Body() body: unknown) {
    return this.exams.submit(body)
  }

  @Delete('attempts/:id')
  remove(@Param('id') id: string) {
    return this.exams.remove(id)
  }
}
