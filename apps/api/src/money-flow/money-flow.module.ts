import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { SavingsModule } from '#/savings'
import { MoneyFlowController } from './money-flow.controller'
import { MoneyFlowService } from './money-flow.service'

@Module({
  // SavingsModule counts « Mis de côté » the one way the app does.
  imports: [AuthModule, SavingsModule],
  controllers: [MoneyFlowController],
  providers: [MoneyFlowService],
})
export class MoneyFlowModule {}
