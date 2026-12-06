import { Module } from '@nestjs/common'
import { KguController } from './kgu.controller.js'
import { KguStateController } from './kgu-state.controller.js'
import { KguStateService } from './kgu-state.service.js'

@Module({ controllers: [KguController, KguStateController], providers: [KguStateService] })
export class KguModule {}
