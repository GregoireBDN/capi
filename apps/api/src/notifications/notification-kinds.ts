import type { NotificationChannel } from '#/database/schema/domain-enums'

/** What a notification shows: a short title, maybe a line, the page. */
export interface NotificationMessage {
  title: string
  body?: string
  /** A path of the app, e.g. `/review`. */
  url: string
  /** The shared expenses it is about: its email alone shows them in full. */
  claimIds?: string[]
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
const LOCKED_KIND_PREFIX = 'security_'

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
  /**
   * A reminder: its default time (minutes after midnight) and days; with
   * `defaultDayOfMonth`, monthly instead (#724): from that day of the month
   * on, at its time, until it went once.
   */
  reminder?: {
    defaultAtMinute: number
    defaultDays: number
    defaultDayOfMonth?: number
  }
  /**
   * Checked once a day at the digest's time and sent with it when the
   * digest is on (#724); no time of its own.
   */
  atDigest?: boolean
  /** « Relevé à importer » (#724): after how many days, this default. */
  staleAfterDays?: number
  /** « Opérations à revoir » (#724): from how many, this default. */
  minCount?: number
  /**
   * Offers « Seulement si je n'ai rien noté aujourd'hui » (#723), with this
   * default; absent = no such option.
   */
  onlyIfNothingNoted?: boolean
  /** « Budget presque atteint » (#725): from what percent, this default. */
  thresholdPercent?: number
  /** « Fin de mois sous le seuil » (#725): the threshold in cents, default. */
  thresholdCents?: number
  /**
   * « Échéance d'enveloppe »: how many days before; « Prévu » pas arrivé:
   * after how many days of imported data (#725). This default.
   */
  delayDays?: number
  /**
   * What the user may narrow it to (#725): `categories` (budget lines) or
   * `accounts` (the forecast's); none chosen = all.
   */
  scope?: 'categories' | 'accounts'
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
  // #724: from the dashboard's « À faire », each once per occurrence.
  statement_to_import: later('reminders', true, {
    live: true,
    reminder: { defaultAtMinute: 10 * 60, defaultDays: SATURDAY },
    staleAfterDays: 7,
  }),
  // #1315: a week before a bank consent ends, and once it did.
  bank_consent: later('reminders', true, { live: true }),
  close_month: later('reminders', true, {
    live: true,
    reminder: {
      defaultAtMinute: 10 * 60,
      defaultDays: EVERY_DAY,
      defaultDayOfMonth: 3,
    },
  }),
  prepare_budget: later('reminders', false, {
    live: true,
    reminder: { defaultAtMinute: 10 * 60, defaultDays: EVERY_DAY },
  }),
  to_review: later('reminders', false, {
    live: true,
    atDigest: true,
    minCount: 1,
  }),
  investment_values: later('investments', false, {
    live: true,
    reminder: {
      defaultAtMinute: 10 * 60,
      defaultDays: EVERY_DAY,
      defaultDayOfMonth: 1,
    },
  }),
  repayments_to_link: later('reminders', false, {
    live: true,
    atDigest: true,
  }),
  // Budget et soldes (#725): checked after each import or entry, each
  // once until its condition ends (`notifications/alerts/`).
  budget_almost_reached: later('budget', false, {
    live: true,
    thresholdPercent: 80,
    scope: 'categories',
  }),
  budget_over: later('budget', true, { live: true }),
  ahead_of_month: later('budget', false, { live: true }),
  month_end_below_threshold: later('budget', true, {
    live: true,
    thresholdCents: 0,
    scope: 'accounts',
  }),
  envelope_filled: later('budget', false, { live: true }),
  envelope_due: later('budget', false, { live: true, delayDays: 15 }),
  // #941: two weeks before a gift card's last day, once per card.
  gift_card_expiring: later('budget', true, { live: true }),
  // Abonnements (#725)
  debit_tomorrow: later('subscriptions', false, {
    live: true,
    reminder: { defaultAtMinute: 19 * 60, defaultDays: EVERY_DAY },
  }),
  expected_not_arrived: later('subscriptions', false, {
    live: true,
    delayDays: 5,
  }),
  price_changed: later('subscriptions', true, { live: true }),
  subscription_detected: later('subscriptions', false, { live: true }),
  prepaid_renewal: later('subscriptions', true, { live: true }),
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
  // #726: checked with the digest, each once per episode.
  crypto_prices_stale: later('investments', false, {
    live: true,
    atDigest: true,
  }),
  wallet_sync_failed: later('investments', false, {
    live: true,
    atDigest: true,
  }),
  // Sécurité: locked on, at least by email; sent at once (#726,
  // `SecurityNotices`).
  security_new_sign_in: later('security', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  security_sign_in_changed: later('security', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
  security_token_created: later('security', true, {
    live: true,
    urgent: true,
    defaultChannel: 'both',
  }),
}

/** Nest token of the catalogue, replaced by the specs. */
export const NOTIFICATION_CATALOGUE = Symbol('NOTIFICATION_CATALOGUE')

/** « Relevé à importer » (#724): the delays offered, in days. */
export const STALE_AFTER_DAYS_CHOICES = [7, 14, 21, 30, 60] as const
/** « Opérations à revoir » (#724): the thresholds offered. */
export const MIN_COUNT_CHOICES = [1, 10] as const
/** A monthly reminder's day: 1 to 28, so that every month has it. */
export const LAST_DAY_OF_MONTH = 28

/** « Budget presque atteint » (#725): the thresholds offered, in percent. */
export const THRESHOLD_PERCENT_CHOICES = [
  50, 55, 60, 65, 70, 75, 80, 85, 90, 95,
] as const
/** « Échéance d'enveloppe » (#725): days before the due date offered. */
export const ENVELOPE_DUE_DAYS_CHOICES = [3, 7, 15, 30, 60] as const
/** « Prévu » pas arrivé (#725): days of imported data after its day offered. */
export const EXPECTED_LATE_DAYS_CHOICES = [1, 3, 5, 7, 10] as const
/** The forecast's threshold bound (±1 000 000 000 €), as the web app's. */
export const THRESHOLD_CENTS_LIMIT = 100_000_000_000
