import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { UsageRetentionJob } from './usage-retention.job'
import { UsageController } from './usage.controller'
import { UsageService } from './usage.service'

/** The testers' counters (#1523): docs/domain/usage.md. */
@Module({
  imports: [AuthModule],
  controllers: [UsageController],
  providers: [UsageService, UsageRetentionJob],
  exports: [UsageRetentionJob],
})
export class UsageModule {}
