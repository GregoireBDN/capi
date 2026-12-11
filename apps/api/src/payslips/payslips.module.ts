import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { PayslipsController } from './payslips.controller'
import { PayslipsService } from './payslips.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [PayslipsController],
  providers: [PayslipsService],
})
export class PayslipsModule {}
