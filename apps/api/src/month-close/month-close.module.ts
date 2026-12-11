import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { BudgetsModule } from '#/budgets'
import { DashboardModule } from '#/dashboard'
import { EnvelopesModule } from '#/envelopes'
import { RecurringModule } from '#/recurring'
import { SavingsModule } from '#/savings'
import { MonthCloseController } from './month-close.controller'
import { MonthCloseService } from './month-close.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [
    AuthModule,
    AccountsModule,
    DashboardModule,
    BudgetsModule,
    RecurringModule,
    SavingsModule,
    EnvelopesModule,
  ],
  controllers: [MonthCloseController],
  providers: [MonthCloseService],
})
export class MonthCloseModule {}
