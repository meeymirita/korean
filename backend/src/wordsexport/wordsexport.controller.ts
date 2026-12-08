import { Controller, Get, Query, Res } from '@nestjs/common'
import type { Response } from 'express'
import { Owner } from '../auth/auth.js'
import { WordsExportService } from './wordsexport.service.js'

/** GET /api/words/export: CSV «моих слов»; `?format=anki` отдаёт текст для импорта в Anki (только владелец, гостю 403). */
@Owner()
@Controller('words')
export class WordsExportController {
  constructor(private readonly words: WordsExportService) {}

  @Get('export')
  async export(@Res({ passthrough: true }) res: Response, @Query('format') format?: string) {
    const anki = format === 'anki'
    const { text, count } = anki ? await this.words.anki() : await this.words.csv()
    res.setHeader('Content-Type', anki ? 'text/plain; charset=utf-8' : 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${anki ? 'my-words-anki.txt' : 'my-words.csv'}"`)
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Words-Count', String(count))
    return text
  }
}
