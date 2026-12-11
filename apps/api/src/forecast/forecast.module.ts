import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { OwedModule } from '#/owed/owed.module'
import { RecurringModule } from '#/recurring'
import { ForecastController } from './forecast.controller'
import { ForecastService } from './forecast.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule, RecurringModule, OwedModule],
  controllers: [ForecastController],
  providers: [ForecastService],
  exports: [ForecastService],
})
export class ForecastModule {}
