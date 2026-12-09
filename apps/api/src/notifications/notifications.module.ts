import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth/auth.module'
import { AlertsService } from './alerts/alerts.service'
import { FriendNoticesService } from './friend-notices.service'
import { NotificationSettingsService } from './notification-settings.service'
import { NotificationsController } from './notifications.controller'
import { NotificationsJob } from './notifications.job'
import { NotificationsService } from './notifications.service'
import { NoteMyDayReminder } from './reminders/note-my-day.reminder'
import { SecurityNotices } from './security-notices.service'
import { UnsubscribeController } from './unsubscribe.controller'
import { WebPushService } from './web-push.service'

/** Notifications on the phone and by email (#721, epic #727). */
@Module({
  imports: [AuthModule],
  controllers: [NotificationsController, UnsubscribeController],
  providers: [
    WebPushService,
    NotificationsService,
    NotificationSettingsService,
    NotificationsJob,
    NoteMyDayReminder,
    FriendNoticesService,
    SecurityNotices,
    AlertsService,
  ],
  exports: [NotificationsService, NotificationsJob, AlertsService],
})
export class NotificationsModule {}
