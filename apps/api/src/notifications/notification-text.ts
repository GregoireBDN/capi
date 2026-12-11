import type { NotificationMessage } from './notification-kinds'

/**
 * What a notification's text may never show (#721, `docs/domain/privacy.md`):
 * a euro sign, a figure with cents (`312,40`, `12.50`) or a run of five
 * digits (an account or card number). The same pattern is the database's
 * check on `notification_queue` (POSIX regex, read by Postgres and by JS).
 */
export const NOTIFICATION_TEXT_UNSAFE = '€|[0-9][.,][0-9]{2}|[0-9]{5}'

const unsafe = new RegExp(NOTIFICATION_TEXT_UNSAFE)

/** Whether `text` can be shown on a locked screen. */
export function isSafeNotificationText(text: string): boolean {
  return !unsafe.test(text)
}

/** Whether `url` is a path of the app (never another site). */
export function isAppPath(url: string): boolean {
  return /^\/([^/\\]|$)/.test(url) && url.length <= 200
}

/** Refuses a text a locked screen must never show (a programming error). */
export function assertSafeMessage(message: NotificationMessage): void {
  const texts = [message.title, message.body ?? '']
  if (!texts.every(isSafeNotificationText)) {
    throw new Error('A notification never shows an amount or a number')
  }
  if (!isAppPath(message.url)) {
    throw new Error('A notification opens a page of the app')
  }
}
