import { Module, type OnModuleInit } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { AuthModule } from '#/auth'
import { TransactionExtensions } from '#/transactions'
import { RecurringController } from './recurring.controller'
import { ExpectedChargesJob } from './expected-charges.job'
import { prepaidSuggestions } from './prepaid-suggestions'
import { RecurringExtensions } from './recurring-extensions'
import { RecurringService } from './recurring.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [RecurringController],
  providers: [RecurringService, ExpectedChargesJob, RecurringExtensions],
  // Imports run a detection after a commit or an undo; money owed fills the
  // extensions (#1150).
  exports: [RecurringService, ExpectedChargesJob, RecurringExtensions],
})
export class RecurringModule implements OnModuleInit {
  constructor(private readonly modules: ModuleRef) {}

  /**
   * A listed page of transactions shows « Payé chaque année ? » (#439, #1150).
   * The extensions are looked up rather than imported with
   * `TransactionsModule`: importing it here would load it earlier, which
   * reorders the OpenAPI document's shared enums.
   */
  onModuleInit(): void {
    this.modules
      .get(TransactionExtensions, { strict: false })
      .registerPrepaidSuggestions(prepaidSuggestions)
  }
}
