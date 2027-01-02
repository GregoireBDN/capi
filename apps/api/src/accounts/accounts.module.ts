import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AccountActivityService } from './account-activity.service'
import { AccountExtensions } from './account-extensions'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'
import { GiftCardsJob } from './gift-cards.job'
import { InterestController } from './interest.controller'
import { InterestService } from './interest.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [AccountsController, InterestController],
  providers: [
    AccountsService,
    AccountActivityService,
    AccountExtensions,
    GiftCardsJob,
    InterestService,
  ],
  exports: [AccountsService, AccountExtensions, GiftCardsJob],
})
export class AccountsModule {}
