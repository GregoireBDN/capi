import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AdminFeedbackController } from './admin-feedback.controller'
import { AdminFeedbackService } from './admin-feedback.service'
import { FeedbackRetentionJob } from './feedback-retention.job'
import { FeedbackController } from './feedback.controller'
import { FeedbackService } from './feedback.service'

/** What testers send about Capi (#1685): docs/domain/feedback.md. */
@Module({
  imports: [AuthModule],
  controllers: [FeedbackController, AdminFeedbackController],
  providers: [FeedbackService, AdminFeedbackService, FeedbackRetentionJob],
  exports: [AdminFeedbackService, FeedbackRetentionJob],
})
export class FeedbackModule {}
