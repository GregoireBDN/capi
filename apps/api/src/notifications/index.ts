// Public surface of the notifications domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { AlertsModule } from './alerts/alerts.module'
export {
  NOTICE_NOTIFICATION_KIND,
  type NoticeFacts,
  noticeMessage,
} from './friend-notices.service'
export { NOTICE_EMAIL_PREVIEWS } from './notice-email-previews'
export type { NotificationMessage } from './notification-kinds'
export { NotificationsJob } from './notifications.job'
export { NotificationsModule } from './notifications.module'
export type { ReminderContext, ReminderOutcome } from './notification-hooks'
export { NotificationsService } from './notifications.service'
