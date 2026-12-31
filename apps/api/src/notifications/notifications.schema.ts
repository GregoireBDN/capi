import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  check,
  date,
  index,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { accountsTable } from '#/accounts/accounts.schema'
import { categoriesTable } from '#/categories/categories.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { NOTIFICATION_CHANNELS } from '#/database/schema/domain-enums'
import { ownerColumn } from '#/database/schema/owner'
import { encryptedText } from '#/database/schema/encrypted'
import { NOTIFICATION_TEXT_UNSAFE } from './notification-text'

export const notificationChannelEnum = pgEnum(
  'notification_channel',
  NOTIFICATION_CHANNELS,
)

const unsafe = sql.raw(`'${NOTIFICATION_TEXT_UNSAFE}'`)

/**
 * One device that receives Capi's notifications (#721): a Web Push
 * subscription, as the browser gave it. Only a 404 or 410 from the push
 * service deletes it (the device unsubscribed); signing out never does.
 */
export const pushSubscriptionsTable = pgTable(
  'push_subscriptions',
  {
    ...coreColumns,
    userId: ownerColumn(),
    endpoint: text('endpoint').notNull(),
    /** The browser's public key (P-256, base64url). */
    p256dh: text('p256dh').notNull(),
    /** The browser's auth secret (base64url). */
    auth: text('auth').notNull(),
    deviceName: text('device_name').notNull(),
    /** The last push the push service accepted. */
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [
    unique('push_subscriptions_endpoint_unique').on(t.userId, t.endpoint),
    check(
      'push_subscriptions_endpoint_https',
      sql`${t.endpoint} ~ '^https://' and char_length(${t.endpoint}) <= 2048`,
    ),
    check(
      'push_subscriptions_keys_base64url',
      sql`${t.p256dh} ~ '^[A-Za-z0-9_-]{40,200}={0,2}$' and ${t.auth} ~ '^[A-Za-z0-9_-]{16,64}={0,2}$'`,
    ),
    check(
      'push_subscriptions_device_name_length',
      sql`char_length(${t.deviceName}) between 1 and 60`,
    ),
  ],
)

/** The Apple devices the installed app runs on (#1501). */
export const NATIVE_DEVICE_MODELS = ['iphone', 'ipad'] as const
export type NativeDeviceModel = (typeof NATIVE_DEVICE_MODELS)[number]

/** Apple's two push services: the stores and TestFlight, or a development build. */
export const NATIVE_PUSH_ENVIRONMENTS = ['production', 'sandbox'] as const
export type NativePushEnvironment = (typeof NATIVE_PUSH_ENVIRONMENTS)[number]

/**
 * One phone the installed app runs on (#1501): the token Apple's push
 * service gave the app, and which of Apple's two services it belongs to.
 * Only a 410 from Apple deletes it (the app was removed or the token
 * replaced); signing out never does.
 */
export const nativeDevicesTable = pgTable(
  'native_devices',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** The device token, hexadecimal, as Apple gave it to the app. */
    token: text('token').notNull(),
    model: text('model').$type<NativeDeviceModel>().notNull(),
    environment: text('environment').$type<NativePushEnvironment>().notNull(),
    deviceName: text('device_name').notNull(),
    /** The last push Apple accepted. */
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [
    unique('native_devices_token_unique').on(t.userId, t.token),
    check('native_devices_token_hex', sql`${t.token} ~ '^[0-9a-f]{64,200}$'`),
    check('native_devices_model', sql`${t.model} in ('iphone', 'ipad')`),
    check(
      'native_devices_environment',
      sql`${t.environment} in ('production', 'sandbox')`,
    ),
    check(
      'native_devices_device_name_length',
      sql`char_length(${t.deviceName}) between 1 and 60`,
    ),
  ],
)

/**
 * The user's quiet hours and daily digest (#721); no row = the defaults.
 * Times are minutes after midnight, Europe/Paris.
 */
export const notificationPreferencesTable = pgTable(
  'notification_preferences',
  {
    ...coreColumns,
    userId: ownerColumn(),
    quietHoursEnabled: boolean('quiet_hours_enabled').notNull().default(true),
    quietStartMinute: smallint('quiet_start_minute').notNull().default(1320),
    quietEndMinute: smallint('quiet_end_minute').notNull().default(480),
    digestEnabled: boolean('digest_enabled').notNull().default(false),
    digestMinute: smallint('digest_minute').notNull().default(1140),
  },
  (t) => [
    unique('notification_preferences_user_unique').on(t.userId),
    check(
      'notification_preferences_minutes',
      sql`${t.quietStartMinute} between 0 and 1439 and ${t.quietEndMinute} between 0 and 1439 and ${t.digestMinute} between 0 and 1439`,
    ),
    check(
      'notification_preferences_quiet_not_empty',
      sql`${t.quietStartMinute} <> ${t.quietEndMinute}`,
    ),
  ],
)

/**
 * The user's choice for one kind of notification (#721, its screen #722);
 * a `security_*` kind is always enabled, never push only;
 * no row = the kind's defaults (`notification-kinds.ts`). A reminder has a
 * time and days (bit 0 = Monday … bit 6 = Sunday); `last_reminded_on`
 * keeps it to once a day.
 */
export const notificationSettingsTable = pgTable(
  'notification_settings',
  {
    ...coreColumns,
    userId: ownerColumn(),
    kind: text('kind').notNull(),
    enabled: boolean('enabled').notNull(),
    /**
     * Switched off with its whole subject (#1645), so it comes back with it;
     * a kind the user switched off alone is not paused.
     */
    paused: boolean('paused').notNull().default(false),
    channel: notificationChannelEnum('channel').notNull(),
    remindAtMinute: smallint('remind_at_minute'),
    remindDays: smallint('remind_days'),
    lastRemindedOn: date('last_reminded_on', { mode: 'string' }),
    /**
     * « Noter ma journée » (#723): skipped on a day something was noted by
     * hand; null = the kind's default. Only the kinds that offer it.
     */
    onlyIfNothingNoted: boolean('only_if_nothing_noted'),
    /**
     * A monthly reminder's day (#724: « Clôturer le mois », « Valeurs des
     * placements »), 1–28; null = the kind's default.
     */
    remindDayOfMonth: smallint('remind_day_of_month'),
    /** « Relevé à importer » (#724): after how many days; null = default. */
    staleAfterDays: smallint('stale_after_days'),
    /** « Opérations à revoir » (#724): from how many; null = default. */
    minCount: smallint('min_count'),
    /**
     * What the last reminder was about (#724: a month, a statement's last
     * day, a count), so that the same occurrence never goes twice.
     */
    lastOccurrence: text('last_occurrence'),
    /**
     * « Budget presque atteint » (#725): from what share of the target, in
     * percent; null = the kind's default.
     */
    thresholdPercent: smallint('threshold_percent'),
    /**
     * « Fin de mois sous le seuil » (#725): the forecast's threshold, signed
     * cents; null = the kind's default (0).
     */
    thresholdCents: bigint('threshold_cents', { mode: 'number' }),
    /**
     * « Échéance d'enveloppe » (#725): days before the due date; « Prévu »
     * pas arrivé: days of imported data after its day. Null = default.
     */
    delayDays: smallint('delay_days'),
  },
  (t) => [
    check(
      'notification_settings_paused_is_off',
      sql`not (${t.paused} and ${t.enabled})`,
    ),
    unique('notification_settings_kind_unique').on(t.userId, t.kind),
    check(
      'notification_settings_kind_format',
      sql`${t.kind} ~ '^[a-z][a-z0-9_]{0,39}$'`,
    ),
    check(
      'notification_settings_reminder_complete',
      sql`(${t.remindAtMinute} is null) = (${t.remindDays} is null)`,
    ),
    // Réglages › Notifications (#722): security stays on, at least by email.
    check(
      'notification_settings_security_locked',
      sql`${t.kind} !~ '^security_' or (${t.enabled} and ${t.channel} <> 'push')`,
    ),
    check(
      'notification_settings_reminder_values',
      sql`(${t.remindAtMinute} is null or ${t.remindAtMinute} between 0 and 1439) and (${t.remindDays} is null or ${t.remindDays} between 1 and 127)`,
    ),
    // « Seulement si je n'ai rien noté » belongs to « Noter ma journée » (#723).
    check(
      'notification_settings_only_if_nothing_noted_kind',
      sql`${t.onlyIfNothingNoted} is null or ${t.kind} = 'note_my_day'`,
    ),
    // A monthly reminder's day exists in every month (#724).
    check(
      'notification_settings_day_of_month',
      sql`${t.remindDayOfMonth} is null or (${t.kind} in ('close_month', 'investment_values') and ${t.remindDayOfMonth} between 1 and 28)`,
    ),
    // « Relevé à importer »'s delay: never sooner than « À faire » (7 days).
    check(
      'notification_settings_stale_after_days',
      sql`${t.staleAfterDays} is null or (${t.kind} = 'statement_to_import' and ${t.staleAfterDays} between 7 and 60)`,
    ),
    // « Opérations à revoir »'s threshold.
    check(
      'notification_settings_min_count',
      sql`${t.minCount} is null or (${t.kind} = 'to_review' and ${t.minCount} between 1 and 99)`,
    ),
    // « Budget presque atteint »'s threshold (#725).
    check(
      'notification_settings_threshold_percent',
      sql`${t.thresholdPercent} is null or (${t.kind} = 'budget_almost_reached' and ${t.thresholdPercent} between 50 and 99)`,
    ),
    // « Fin de mois sous le seuil »'s threshold, within the forecast's bound.
    check(
      'notification_settings_threshold_cents',
      sql`${t.thresholdCents} is null or (${t.kind} = 'month_end_below_threshold' and abs(${t.thresholdCents}) <= 100000000000)`,
    ),
    // An envelope's notice, a « Prévu » not arrived: a delay in days.
    check(
      'notification_settings_delay_days',
      sql`${t.delayDays} is null or (${t.kind} in ('envelope_due', 'expected_not_arrived') and ${t.delayDays} between 1 and 60)`,
    ),
    check(
      'notification_settings_last_occurrence',
      sql`${t.lastOccurrence} is null or length(${t.lastOccurrence}) between 1 and 40`,
    ),
  ],
)

/**
 * What a kind of notification watches (#725), when the user narrowed it:
 * « Budget presque atteint »'s categories, « Fin de mois sous le seuil »'s
 * accounts. No row for a kind = all of them (its default).
 */
export const notificationScopesTable = pgTable(
  'notification_scopes',
  {
    ...coreColumns,
    userId: ownerColumn(),
    kind: text('kind').notNull(),
    categoryId: uuid('category_id').references(() => categoriesTable.id, {
      onDelete: 'cascade',
    }),
    accountId: uuid('account_id').references(() => accountsTable.id, {
      onDelete: 'cascade',
    }),
  },
  (t) => [
    unique('notification_scopes_category_unique').on(
      t.userId,
      t.kind,
      t.categoryId,
    ),
    unique('notification_scopes_account_unique').on(
      t.userId,
      t.kind,
      t.accountId,
    ),
    index().on(t.categoryId),
    index().on(t.accountId),
    // A row names one category or one account, never both.
    check(
      'notification_scopes_one_target',
      sql`num_nonnulls(${t.categoryId}, ${t.accountId}) = 1`,
    ),
    // Categories narrow the budget's notice, accounts the forecast's.
    check(
      'notification_scopes_kind',
      sql`(${t.categoryId} is null or ${t.kind} = 'budget_almost_reached') and (${t.accountId} is null or ${t.kind} = 'month_end_below_threshold')`,
    ),
  ],
)

/**
 * What an alert of #725 already told (« Budget dépassé » for a category in
 * a month, an envelope filled…): one row per subject while its condition
 * holds, so that it goes once; deleted when the condition ends (back under
 * the threshold), so that it may go again. A subject is ids and dates only,
 * never an amount or a label.
 */
export const notificationAlertsTable = pgTable(
  'notification_alerts',
  {
    ...coreColumns,
    userId: ownerColumn(),
    kind: text('kind').notNull(),
    subject: text('subject').notNull(),
  },
  (t) => [
    unique('notification_alerts_subject_unique').on(
      t.userId,
      t.kind,
      t.subject,
    ),
    check(
      'notification_alerts_kind_format',
      sql`${t.kind} ~ '^[a-z][a-z0-9_]{0,39}$'`,
    ),
    // Ids, months and days only: never an amount or a label.
    check(
      'notification_alerts_subject_format',
      sql`${t.subject} ~ '^[0-9a-f:-]{1,80}$'`,
    ),
  ],
)

/**
 * Notifications waiting to go (#721): until the end of the quiet hours, or
 * the digest's time when `digest`. A row is deleted when it is sent. The
 * text never carries an amount, a balance, a bank label or an account
 * number: no `€`, no figure with cents, no run of five digits.
 */
export const notificationQueueTable = pgTable(
  'notification_queue',
  {
    ...coreColumns,
    userId: ownerColumn(),
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    /** The page the notification opens, a path of the app. */
    url: text('url').notNull(),
    channel: notificationChannelEnum('channel').notNull(),
    digest: boolean('digest').notNull(),
    /** The shared expenses it is about, ids only: read when the email goes. */
    claimIds: uuid('claim_ids').array(),
    deliverAfter: timestamp('deliver_after', { withTimezone: true }).notNull(),
  },
  (t) => [
    index().on(t.userId, t.deliverAfter),
    check(
      'notification_queue_kind_format',
      sql`${t.kind} ~ '^[a-z][a-z0-9_]{0,39}$'`,
    ),
    check(
      'notification_queue_text_length',
      sql`char_length(${t.title}) between 1 and 80 and (${t.body} is null or char_length(${t.body}) between 1 and 160)`,
    ),
    check(
      'notification_queue_text_has_no_amount',
      sql`${t.title} !~ ${unsafe} and (${t.body} is null or ${t.body} !~ ${unsafe})`,
    ),
    check(
      'notification_queue_claims_count',
      sql`${t.claimIds} is null or cardinality(${t.claimIds}) between 1 and 100`,
    ),
    check(
      'notification_queue_url_is_app_path',
      sql`${t.url} ~ '^/([^/\\\\]|$)' and char_length(${t.url}) <= 200`,
    ),
  ],
)

/**
 * The server's VAPID key pair (#721), global: made once when the
 * environment gives none (`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`), so
 * previews and staging push without setup. One row at most.
 */
export const webPushKeysTable = pgTable(
  'web_push_keys',
  {
    ...coreColumns,
    singleton: boolean('singleton').notNull().default(true),
    publicKey: text('public_key').notNull(),
    /** Encrypted at rest (#569). */
    privateKey: encryptedText('web_push_keys', 'private_key').notNull(),
  },
  (t) => [
    unique('web_push_keys_singleton_unique').on(t.singleton),
    check('web_push_keys_singleton', sql`${t.singleton}`),
    check(
      'web_push_keys_base64url',
      sql`${t.publicKey} ~ '^[A-Za-z0-9_-]{80,100}$'`,
    ),
  ],
)

export type PushSubscriptionRow = typeof pushSubscriptionsTable.$inferSelect
export type NativeDeviceRow = typeof nativeDevicesTable.$inferSelect
export type NotificationQueueRow = typeof notificationQueueTable.$inferSelect
