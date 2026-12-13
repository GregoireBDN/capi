import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { CategoriesModule } from '#/categories'
import { CaptureController } from './capture.controller'
import { CaptureService } from './capture.service'

/** Payments captured on the phone, « À confirmer » (#1017). */
@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules.
  imports: [AuthModule, CategoriesModule],
  controllers: [CaptureController],
  providers: [CaptureService],
})
export class CaptureModule {}
