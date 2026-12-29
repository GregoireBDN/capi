import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { EnvelopesModule } from '#/envelopes'
import { RecurringModule } from '#/recurring'
import { YearReviewController } from './year-review.controller'
import { YearReviewService } from './year-review.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule, RecurringModule, EnvelopesModule],
  controllers: [YearReviewController],
  providers: [YearReviewService],
  exports: [YearReviewService],
})
export class YearReviewModule {}
