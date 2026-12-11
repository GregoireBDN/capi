import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { EnvelopesModule } from '#/envelopes/envelopes.module'
import { SavingsModule } from '#/savings/savings.module'
import { ReservesController } from './reserves.controller'
import { ReservesService } from './reserves.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, EnvelopesModule, SavingsModule],
  controllers: [ReservesController],
  providers: [ReservesService],
})
export class ReservesModule {}
