import { Module } from '@nestjs/common'
import { PlansController } from './plans.controller.js'
import { PlanRemindService } from './plan-remind.service.js'
import { PlansService } from './plans.service.js'

@Module({ controllers: [PlansController], providers: [PlansService, PlanRemindService] })
export class PlansModule {}
