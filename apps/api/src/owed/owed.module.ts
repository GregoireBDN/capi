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
import { applyRecurringShares } from './recurring-shares'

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
  ],
  providers: [
    OwedService,
    LinkedService,
    RepaymentRequestsService,
    ContactChargesService,
    ContactChargesJob,
    PayAheadService,
    ContactPhotosService,
  ],
  exports: [OwedService, ContactChargesJob, LinkedService],
})
export class OwedModule implements OnModuleInit {
  constructor(private readonly recurring: RecurringExtensions) {}

  /** The charges of a shared recurring item get their share (#359, #1150). */
  onModuleInit(): void {
    this.recurring.registerShares(applyRecurringShares)
  }
}
