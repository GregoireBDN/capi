import type { NotificationChannel } from '#/database/schema/domain-enums'

/** What a notification shows: a short title, maybe a line, the page. */
export interface NotificationMessage {
  title: string
  body?: string
  /** A path of the app, e.g. `/review`. */
  url: string
}

/** A kind of notification and its defaults (#721; the list: #722–#726). */
export interface NotificationKindDefinition {
  /** Never waits for the daily digest (quiet hours still apply). */
  urgent: boolean
  defaultEnabled: boolean
  defaultChannel: NotificationChannel
  /** A reminder: its default time (minutes after midnight) and days. */
  reminder?: { defaultAtMinute: number; defaultDays: number }
}

/** Every day of the week, as `remind_days` bits (bit 0 = Monday). */
export const EVERY_DAY = 0b1111111

/**
 * The catalogue. Empty in the foundation: each notification's ticket adds
 * its kind here (and, for a reminder, its message with
 * `NotificationsService.registerReminder`).
 */
export const NOTIFICATION_KINDS: Readonly<
  Record<string, NotificationKindDefinition>
> = {}

/** Nest token of the catalogue, replaced by the specs. */
export const NOTIFICATION_CATALOGUE = Symbol('NOTIFICATION_CATALOGUE')
