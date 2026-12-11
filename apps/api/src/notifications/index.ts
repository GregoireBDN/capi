// Public surface of the notifications domain: what other domains use. Import
// notifications through this file only; its other files are internal (#971).
export { AlertsModule } from './alerts/alerts.module'
export {
  NOTICE_NOTIFICATION_KIND,
  type NoticeFacts,
  noticeMessage,
} from './friend-notices.service'
export type { NotificationMessage } from './notification-kinds'
export { NotificationsJob } from './notifications.job'
export { NotificationsModule } from './notifications.module'
export {
  NotificationsService,
  type ReminderContext,
  type ReminderOutcome,
} from './notifications.service'
