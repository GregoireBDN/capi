import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { SharedBudgetsController } from './shared-budgets.controller'
import { SharedBudgetsService } from './shared-budgets.service'

@Module({
  imports: [AuthModule],
  controllers: [SharedBudgetsController],
  providers: [SharedBudgetsService],
  exports: [SharedBudgetsService],
})
export class SharedBudgetsModule {}
