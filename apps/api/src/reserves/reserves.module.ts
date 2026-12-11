import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { EnvelopesModule } from '#/envelopes'
import { SavingsModule } from '#/savings'
import { ReservesController } from './reserves.controller'
import { ReservesService } from './reserves.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule, EnvelopesModule, SavingsModule],
  controllers: [ReservesController],
  providers: [ReservesService],
})
export class ReservesModule {}
