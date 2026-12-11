import { Module } from '@nestjs/common'
import { AccountsModule } from '#/accounts'
import { AuthModule } from '#/auth'
import { EnvelopesController } from './envelopes.controller'
import { EnvelopesService } from './envelopes.service'
import { LinePaymentsService } from './line-payments.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, AccountsModule],
  controllers: [EnvelopesController],
  providers: [EnvelopesService, LinePaymentsService],
  exports: [EnvelopesService],
})
export class EnvelopesModule {}
