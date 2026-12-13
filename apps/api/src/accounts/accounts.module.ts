import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AccountActivityService } from './account-activity.service'
import { AccountExtensions } from './account-extensions'
import { AccountsController } from './accounts.controller'
import { AccountsService } from './accounts.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [AccountsController],
  providers: [AccountsService, AccountActivityService, AccountExtensions],
  exports: [AccountsService, AccountExtensions],
})
export class AccountsModule {}
