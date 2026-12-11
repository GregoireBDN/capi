import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { SavingsModule } from '#/savings/savings.module'
import { MoneyFlowController } from './money-flow.controller'
import { MoneyFlowService } from './money-flow.service'

@Module({
  // SavingsModule counts « Mis de côté » the one way the app does.
  imports: [AuthModule, SavingsModule],
  controllers: [MoneyFlowController],
  providers: [MoneyFlowService],
})
export class MoneyFlowModule {}
