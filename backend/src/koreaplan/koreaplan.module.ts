import { Module } from '@nestjs/common'
import { KoreaPlanController } from './koreaplan.controller.js'
import { KoreaPlanService } from './koreaplan.service.js'

@Module({ controllers: [KoreaPlanController], providers: [KoreaPlanService] })
export class KoreaPlanModule {}
