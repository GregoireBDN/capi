import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { CategoriesModule } from '#/categories'
import { TransactionsModule } from '#/transactions'
import { CaptureController } from './capture.controller'
import { CaptureService } from './capture.service'
import { OfflineEntryService } from './offline-entry.service'
import { PhoneCaptureService } from './phone-capture.service'

/**
 * Payments captured on the phone, « Paiements notés » (#1017), and the « Capi »
 * shortcut's text with the cards it names (#1018); entries noted in the app
 * without a connection (#1293).
 */
@Module({
  // AuthModule provides JwtGuard; CategoriesModule the categorization rules;
  // TransactionsModule adds a transaction by hand.
  imports: [AuthModule, CategoriesModule, TransactionsModule],
  controllers: [CaptureController],
  providers: [CaptureService, OfflineEntryService, PhoneCaptureService],
})
export class CaptureModule {}
