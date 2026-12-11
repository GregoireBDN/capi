import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { BudgetsController } from './budgets.controller'
import { BudgetsService } from './budgets.service'
import { BudgetFixedChargesService } from './fixed-charges.service'
import { RecurringModule } from '#/recurring/recurring.module'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on;
  // RecurringModule the subscriptions inside each line (#999).
  imports: [AuthModule, RecurringModule],
  controllers: [BudgetsController],
  providers: [BudgetsService, BudgetFixedChargesService],
  exports: [BudgetsService],
})
export class BudgetsModule {}
