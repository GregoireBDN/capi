// Public surface of the email domain: what other domains use. Import
// email through this file only; its other files are internal (#971).
export { EmailAdminModule } from './email-admin.module'
export { EmailModule } from './email.module'
export { EmailService } from './email.service'
export { smtpErrorClass } from './smtp-errors'
export { NotificationEmail } from './templates/notification'
