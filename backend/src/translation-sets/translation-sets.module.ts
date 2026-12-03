import { Module } from '@nestjs/common'
import { TranslationSetsController } from './translation-sets.controller.js'
import { TranslationSetsService } from './translation-sets.service.js'

@Module({ controllers: [TranslationSetsController], providers: [TranslationSetsService], exports: [TranslationSetsService] })
export class TranslationSetsModule {}
