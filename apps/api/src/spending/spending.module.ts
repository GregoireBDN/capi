import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { RecurringModule } from '#/recurring'
import { SpendingController } from './spending.controller'
import { SpendingService } from './spending.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on;
  // RecurringModule the series whose costs are still expected this month.
  imports: [AuthModule, RecurringModule],
  controllers: [SpendingController],
  providers: [SpendingService],
  // The welcome (#1535) reads a month's expenses by category.
  exports: [SpendingService],
})
export class SpendingModule {}
