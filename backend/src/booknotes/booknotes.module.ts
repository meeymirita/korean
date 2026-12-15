import { Module } from '@nestjs/common'
import { BookNotesController } from './booknotes.controller.js'
import { BookNotesService } from './booknotes.service.js'

@Module({ controllers: [BookNotesController], providers: [BookNotesService] })
export class BookNotesModule {}
