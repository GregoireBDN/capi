// Public surface of the email domain: what other domains use.
// Import it through this file only; its other files are internal (#971).
export { EmailModule } from './email.module'
export { EmailService } from './email.service'
export { EmailSendError, smtpErrorClass } from './smtp-errors'
export { NotificationEmail } from './templates/notification'
export type { NotificationSubject } from './templates/notification'
export type { EmailExpense } from './layout'
export { writeEmailPreviews } from './preview'
