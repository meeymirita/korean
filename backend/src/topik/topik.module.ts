import { Module } from '@nestjs/common'
import { TopikExamsService } from './exams.service.js'
import { TopikController } from './topik.controller.js'
import { TopikService } from './topik.service.js'

@Module({ controllers: [TopikController], providers: [TopikService, TopikExamsService] })
export class TopikModule {}
