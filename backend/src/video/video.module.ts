import { Module } from '@nestjs/common'
import { CourseController } from './course.controller.js'
import { VideoController } from './video.controller.js'

@Module({ controllers: [VideoController, CourseController] })
export class VideoModule {}
