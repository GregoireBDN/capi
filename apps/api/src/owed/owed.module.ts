import { AfterFilingHooks } from '#/common/hooks/after-filing'
import { Module, type OnModuleInit } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { NotificationsModule } from '#/notifications/notifications.module'
import { RecurringExtensions, RecurringModule } from '#/recurring'
import { TransactionsModule } from '#/transactions'
import {
  ContactsController,
  OwedController,
  ReceivablesController,
} from './owed.controller'
import { OwedLinksController } from './owed-links.controller'
import { CategorySharesController } from './category-shares.controller'
import { CategorySharesService } from './category-shares.service'
import { ContactChargesController } from './contact-charges.controller'
import { ContactPhotosController } from './contact-photos.controller'
import { ContactPhotosService } from './contact-photos.service'
import { ContactChargesJob } from './contact-charges.job'
import { ContactChargesService } from './contact-charges.service'
import { LinkedController } from './linked/linked.controller'
import { LinkedService } from './linked/linked.service'
import { RepaymentRequestsService } from './linked/repayment-requests.service'
import { OwedService } from './owed.service'
import { PayAheadService } from './pay-ahead.service'
import { TransferOptionsController } from './transfer-options.controller'
import { applyCategoryShares } from './category-shares'
import type { Tx } from './owed-store'
import { applyOwnShares } from './own-shares'

/** Money owed between the owner and the people around him (#359). */
@Module({
  imports: [
    AuthModule,
    TransactionsModule,
    RecurringModule,
    NotificationsModule,
  ],
  controllers: [
    ContactsController,
    OwedController,
    ReceivablesController,
    OwedLinksController,
    LinkedController,
    ContactChargesController,
    ContactPhotosController,
    TransferOptionsController,
    CategorySharesController,
  ],
  providers: [
    OwedService,
    LinkedService,
    RepaymentRequestsService,
    ContactChargesService,
    ContactChargesJob,
    PayAheadService,
    ContactPhotosService,
    CategorySharesService,
  ],
  exports: [OwedService, ContactChargesJob, LinkedService],
})
export class OwedModule implements OnModuleInit {
  constructor(
    private readonly recurring: RecurringExtensions,
    private readonly filed: AfterFilingHooks,
  ) {}

  /**
   * The charges of a shared recurring item get their share (#359, #1150),
   * then the expenses of a shared category (#1879), and those as soon as
   * anything files an expense in one.
   */
  onModuleInit(): void {
    this.recurring.registerShares(applyOwnShares)
    this.filed.add((tx) => applyCategoryShares(tx as Tx))
  }
}
