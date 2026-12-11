import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { NotificationsModule } from '#/notifications/notifications.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { TransactionsModule } from '#/transactions/transactions.module'
import {
  ContactsController,
  OwedController,
  ReceivablesController,
} from './owed.controller'
import { OwedLinksController } from './owed-links.controller'
import { LinkedController } from './linked/linked.controller'
import { LinkedService } from './linked/linked.service'
import { RepaymentRequestsService } from './linked/repayment-requests.service'
import { OwedService } from './owed.service'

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
  ],
  providers: [OwedService, LinkedService, RepaymentRequestsService],
  exports: [OwedService],
})
export class OwedModule {}
