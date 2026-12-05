import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { TransparencyController } from './transparency.controller'
import { TransparencyService } from './transparency.service'

/** What users can check about the operator (#743, ADR 0011 option A). */
@Module({
  imports: [AuthModule],
  controllers: [TransparencyController],
  providers: [TransparencyService],
})
export class TransparencyModule {}
