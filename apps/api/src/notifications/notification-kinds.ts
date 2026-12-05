import type { NotificationChannel } from '#/database/schema/domain-enums'

/** What a notification shows: a short title, maybe a line, the page. */
export interface NotificationMessage {
  title: string
  body?: string
  /** A path of the app, e.g. `/review`. */
  url: string
}

/** The families of Réglages › Notifications (#722), in screen order. */
export const NOTIFICATION_FAMILIES = [
  'reminders',
  'budget',
  'subscriptions',
  'friends',
  'investments',
  'security',
] as const
export type NotificationFamily = (typeof NOTIFICATION_FAMILIES)[number]

/**
 * Kinds whose name starts with this are locked on (#722): always enabled,
 * at least by email. The database checks it too
 * (`notification_settings_security_locked`).
 */
export const LOCKED_KIND_PREFIX = 'security_'

export function isLockedKind(kind: string): boolean {
  return kind.startsWith(LOCKED_KIND_PREFIX)
}

/** A kind of notification and its defaults (#721; the list: #722–#726). */
export interface NotificationKindDefinition {
  /** Its group in Réglages › Notifications. */
  family: NotificationFamily
  /**
   * Something sends it already. A kind not live yet is listed in Réglages
   * (its choice kept for the day it is) with « Bientôt »; its ticket sets
   * this when it starts sending.
   */
  live: boolean
  /** Never waits for the daily digest (quiet hours still apply). */
  urgent: boolean
  defaultEnabled: boolean
  defaultChannel: NotificationChannel
  /** A reminder: its default time (minutes after midnight) and days. */
  reminder?: { defaultAtMinute: number; defaultDays: number }
  /**
   * Offers « Seulement si je n'ai rien noté aujourd'hui » (#723), with this
   * default; absent = no such option.
   */
  onlyIfNothingNoted?: boolean
}

/** Every day of the week, as `remind_days` bits (bit 0 = Monday). */
export const EVERY_DAY = 0b1111111
const SATURDAY = 1 << 5

const later = (
  family: NotificationFamily,
  defaultEnabled: boolean,
  extra: Partial<NotificationKindDefinition> = {},
): NotificationKindDefinition => ({
  family,
  live: false,
  urgent: false,
  defaultEnabled,
  defaultChannel: 'push',
  ...extra,
})

/**
 * The catalogue, as the owner chose it on 2026-12-04 (« Notifications de
 * Capi »), in screen order. Each notification's ticket (#723–#726) sets
 * `live` when it starts sending (and, for a reminder, registers its message
 * with `NotificationsService.registerReminder`). The web app names and
 * draws each kind (`apps/web/src/components/notifications/kinds.ts`).
 */
export const NOTIFICATION_KINDS: Readonly<
  Record<string, NotificationKindDefinition>
> = {
  // Rappels
  note_my_day: later('reminders', true, {
    live: true,
    reminder: { defaultAtMinute: 21 * 60, defaultDays: EVERY_DAY },
    onlyIfNothingNoted: true,
  }),
  statement_to_import: later('reminders', true, {
    reminder: { defaultAtMinute: 10 * 60, defaultDays: SATURDAY },
  }),
  close_month: later('reminders', true),
  prepare_budget: later('reminders', false),
  to_review: later('reminders', false),
  investment_values: later('reminders', false),
  repayments_to_link: later('reminders', false),
  // Budget et soldes
  budget_almost_reached: later('budget', false),
  budget_over: later('budget', true),
  ahead_of_month: later('budget', false),
  month_end_below_threshold: later('budget', true),
  envelope_filled: later('budget', false),
  envelope_due: later('budget', false),
  // Abonnements
  debit_tomorrow: later('subscriptions', false, {
    reminder: { defaultAtMinute: 19 * 60, defaultDays: EVERY_DAY },
  }),
  expected_not_arrived: later('subscriptions', false),
  price_changed: later('subscriptions', true),
  subscription_detected: later('subscriptions', false),
  prepaid_renewal: later('subscriptions', true),
  // Entre amis
  // #580: the friends' kinds go by email too, as a friend may not have
  // Capi on their phone.
  friend_repaid: later('friends', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  repayment_requested: later('friends', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  shared_expense_added: later('friends', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  link_requested: later('friends', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  shared_budget_changed: later('friends', false, {
    live: true,
    defaultChannel: 'both',
  }),
  invitation_accepted: later('friends', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  // Placements et crypto
  crypto_prices_stale: later('investments', false),
  wallet_sync_failed: later('investments', false),
  // Sécurité: locked on, at least by email
  security_new_sign_in: later('security', true, {
    urgent: true,
    defaultChannel: 'both',
  }),
  security_sign_in_changed: later('security', true, {
    urgent: true,
    defaultChannel: 'both',
  }),
  security_token_created: later('security', true, {
    urgent: true,
    defaultChannel: 'both',
  }),
}

/** Nest token of the catalogue, replaced by the specs. */
export const NOTIFICATION_CATALOGUE = Symbol('NOTIFICATION_CATALOGUE')
