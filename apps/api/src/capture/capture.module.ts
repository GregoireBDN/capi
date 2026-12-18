import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { CategoriesModule } from '#/categories'
import { CaptureController } from './capture.controller'
import { CaptureService } from './capture.service'
import { PhoneCaptureService } from './phone-capture.service'

/**
 * Payments captured on the phone, « À confirmer » (#1017), and the « Capi »
 * shortcut's text with the cards it names (#1018).
 */
@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules.
  imports: [AuthModule, CategoriesModule],
  controllers: [CaptureController],
  providers: [CaptureService, PhoneCaptureService],
})
export class CaptureModule {}
