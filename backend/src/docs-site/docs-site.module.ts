import { Module } from '@nestjs/common'
import { DocsSiteController } from './docs-site.controller.js'

@Module({ controllers: [DocsSiteController] })
export class DocsSiteModule {}
