import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { NotificationsModule } from '#/notifications/notifications.module'
import { RecurringModule } from '#/recurring'
import { TransactionsModule } from '#/transactions'
import {
  ContactsController,
  OwedController,
  ReceivablesController,
} from './owed.controller'
import { OwedLinksController } from './owed-links.controller'
import { ContactChargesController } from './contact-charges.controller'
import { ContactChargesJob } from './contact-charges.job'
import { ContactChargesService } from './contact-charges.service'
import { LinkedController } from './linked/linked.controller'
import { LinkedService } from './linked/linked.service'
import { RepaymentRequestsService } from './linked/repayment-requests.service'
import { OwedService } from './owed.service'
import { PayAheadService } from './pay-ahead.service'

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
  ],
  providers: [
    OwedService,
    LinkedService,
    RepaymentRequestsService,
    ContactChargesService,
    ContactChargesJob,
    PayAheadService,
  ],
  exports: [OwedService, ContactChargesJob, LinkedService],
})
export class OwedModule {}
