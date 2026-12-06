import { Module } from '@nestjs/common'
import { KguController } from './kgu.controller.js'

@Module({ controllers: [KguController] })
export class KguModule {}
