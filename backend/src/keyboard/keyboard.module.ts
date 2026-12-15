import { Module } from '@nestjs/common'
import { KeyboardController } from './keyboard.controller.js'
import { KeyboardService } from './keyboard.service.js'

@Module({ controllers: [KeyboardController], providers: [KeyboardService] })
export class KeyboardModule {}
