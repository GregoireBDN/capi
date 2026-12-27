import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { RecurringModule } from '#/recurring'
import { SavingsModule } from '#/savings'
import { SpendingModule } from '#/spending'
import { WelcomeController } from './welcome.controller'
import { WelcomeService } from './welcome.service'

@Module({
  // Each figure is counted the one way the app counts it: the month's
  // expenses by SpendingModule, « Mis de côté » by SavingsModule, what
  // comes back by RecurringModule.
  imports: [AuthModule, SpendingModule, SavingsModule, RecurringModule],
  controllers: [WelcomeController],
  providers: [WelcomeService],
})
export class WelcomeModule {}
