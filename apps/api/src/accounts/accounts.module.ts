import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AccountActivityService } from './account-activity.service'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'
import { GiftCardsJob } from './gift-cards.job'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [AccountsController],
  providers: [AccountsService, AccountActivityService, GiftCardsJob],
  exports: [AccountsService, GiftCardsJob],
})
export class AccountsModule {}
