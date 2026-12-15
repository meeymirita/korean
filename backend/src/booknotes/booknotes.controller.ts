import { Body, Controller, Get, Param, Put } from '@nestjs/common'
import { Owner } from '../auth/auth.js'
import { BookNotesService } from './booknotes.service.js'

/** /api/book-notes: заметки под графиком уроков (только владельцу). */
@Owner()
@Controller('book-notes')
export class BookNotesController {
  constructor(private readonly notes: BookNotesService) {}

  @Get()
  get() {
    return this.notes.get()
  }

  /** `PUT /api/book-notes/2A` с `{ text }`: сохранить заметку книги (пустой текст убирает её) */
  @Put(':book')
  set(@Param('book') book: string, @Body() body: unknown) {
    return this.notes.set(book, body)
  }
}
