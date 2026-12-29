import { Module } from '@nestjs/common'
import { AuthModule } from '#/auth'
import { AlertsService } from './alerts/alerts.service'
import { FriendNoticesService } from './friend-notices.service'
import { NativeDevicesController } from './native-devices.controller'
import { apnsKeyFrom } from './apns.config'
import { APNS_KEY, NativePushService } from './native-push.service'
import { NotificationSettingsService } from './notification-settings.service'
import { NotificationSubjectsService } from './notification-subjects.service'
import { NotificationsController } from './notifications.controller'
import { NotificationsJob } from './notifications.job'
import { NotificationsService } from './notifications.service'
import { PushService } from './push.service'
import { NoteMyDayReminder } from './reminders/note-my-day.reminder'
import { SecurityNotices } from './security-notices.service'
import { UnsubscribeController } from './unsubscribe.controller'
import { WebPushService } from './web-push.service'

/** Notifications on the phone and by email (#721, epic #727). */
@Module({
  imports: [AuthModule],
  controllers: [
    NotificationsController,
    NativeDevicesController,
    UnsubscribeController,
  ],
  providers: [
    WebPushService,
    // Read at boot: a key set up in part stops the API (#1501).
    { provide: APNS_KEY, useFactory: () => apnsKeyFrom() },
    NativePushService,
    PushService,
    NotificationsService,
    NotificationSettingsService,
    NotificationSubjectsService,
    NotificationsJob,
    NoteMyDayReminder,
    FriendNoticesService,
    SecurityNotices,
    AlertsService,
  ],
  exports: [NotificationsService, NotificationsJob, AlertsService],
})
export class NotificationsModule {}
