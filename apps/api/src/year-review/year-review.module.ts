import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts/accounts.module'
import { AuthModule } from '#/auth/auth.module'
import { EnvelopesModule } from '#/envelopes/envelopes.module'
import { RecurringModule } from '#/recurring/recurring.module'
import { YearReviewController } from './year-review.controller'
import { YearReviewService } from './year-review.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule, RecurringModule, EnvelopesModule],
  controllers: [YearReviewController],
  providers: [YearReviewService],
})
export class YearReviewModule {}
