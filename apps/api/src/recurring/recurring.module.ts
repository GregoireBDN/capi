import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { RecurringController } from './recurring.controller'
import { ExpectedChargesJob } from './expected-charges.job'
import { RecurringService } from './recurring.service'

@Module({
  // AuthModule provides JwtGuard and the JwtService it depends on.
  imports: [AuthModule],
  controllers: [RecurringController],
  providers: [RecurringService, ExpectedChargesJob],
  // Imports run a detection after a commit or an undo.
  exports: [RecurringService, ExpectedChargesJob],
})
export class RecurringModule {}
