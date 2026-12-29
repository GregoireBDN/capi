import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { InvestmentsModule } from '#/investments/investments.module'
import { SavingsController } from './savings.controller'
import { SavingsService } from './savings.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule, InvestmentsModule],
  controllers: [SavingsController],
  providers: [SavingsService],
  // The month-end review (#75) reads the target and the goals; the
  // assistant (#1671) the investments savings are made of.
  exports: [SavingsService, InvestmentsModule],
})
export class SavingsModule {}
