import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AdminAnnouncementsController } from './admin-announcements.controller'
import { AdminAnnouncementsService } from './admin-announcements.service'
import { AnnouncementRetentionJob } from './announcement-retention.job'
import { AnnouncementsController } from './announcements.controller'
import { AnnouncementsService } from './announcements.service'
import { CaptureInviteService } from './capture-invite.service'

/** The admin's messages to some users (#1850): docs/domain/announcements.md. */
@Module({
  imports: [AuthModule],
  controllers: [AnnouncementsController, AdminAnnouncementsController],
  providers: [
    AnnouncementsService,
    AdminAnnouncementsService,
    AnnouncementRetentionJob,
    CaptureInviteService,
  ],
  exports: [AnnouncementRetentionJob],
})
export class AnnouncementsModule {}
