import { Module } from '@nestjs/common'
import { HomeModeController } from './homemode.controller.js'
import { HomeModeService } from './homemode.service.js'
import { SiteImgController } from './siteimg.controller.js'
import { SiteImgService } from './siteimg.service.js'

@Module({ controllers: [SiteImgController, HomeModeController], providers: [SiteImgService, HomeModeService] })
export class SiteImgModule {}
