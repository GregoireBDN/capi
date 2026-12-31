// Public surface of the notifications domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { AlertsModule } from './alerts/alerts.module'

export { NOTIFICATION_EMAIL_PREVIEWS } from './notification-email-previews'
export type { NotificationMessage } from './notification-kinds'
export { NotificationsJob } from './notifications.job'
export { NotificationsModule } from './notifications.module'
export type { ReminderContext, ReminderOutcome } from './notification-hooks'
export { NotificationsService } from './notifications.service'
