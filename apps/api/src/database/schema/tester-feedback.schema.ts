import { type AnyColumn, sql } from 'drizzle-orm'
import { check, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import {
  FEEDBACK_DEVICE_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_STATES,
  FEEDBACK_VERSION_MAX,
  type FeedbackKind,
  type FeedbackState,
} from '@capi/shared/feedback'
import {
  keysOf,
  USAGE_PLATFORMS,
  USAGE_SCREENS,
  type UsagePlatform,
  type UsageScreen,
} from '@capi/shared/usage'
import { coreColumns } from '#/database/schema/core.schema'
import { encryptedText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'

/** Constant names only (`@capi/shared`), never anything typed. */
const oneOf = (column: AnyColumn, names: readonly string[]) =>
  sql`${column} in (${sql.raw(names.map((name) => `'${name}'`).join(', '))})`

/** Room for a 400 KiB picture in base64, encrypted then in base64 again. */
const PICTURE_MAX_LENGTH = 750_000

/**
 * What a tester sends about Capi (#1685): a picture of the page they were on
 * and a few words. A private row of theirs (ADR 0009) that they hand to the
 * admin: a second policy, `tester_feedback_admin`, lets an admin account read
 * and settle it, nobody else.
 *
 * The text and the picture are encrypted with the server's keys (#569), not
 * the tester's own: the admin has to read them. `screen` is a page's name
 * from a closed list, never an address. Never logged.
 */
export const testerFeedbackTable = pgTable(
  'tester_feedback',
  {
    ...coreColumns,
    /** Only a tester (`users.tester_since`): the database refuses others. */
    userId: ownerColumn(),
    kind: text('kind').$type<FeedbackKind>().notNull(),
    /** Null when the picture says it all. */
    text: encryptedText('tester_feedback', 'text'),
    /** A JPEG in base64, metadata dropped; null when none could be taken. */
    picture: encryptedText('tester_feedback', 'picture'),
    /** Null for a page outside the list. */
    screen: text('screen').$type<UsageScreen>(),
    platform: text('platform').$type<UsagePlatform>().notNull(),
    /** Capi's version on the device. */
    appVersion: text('app_version'),
    /** The model (« iPhone 15 ») or the browser and its size. */
    device: text('device'),
    state: text('state').$type<FeedbackState>().notNull().default('new'),
    /** Set while the state is `done`; deleted 90 days after. */
    settledAt: timestamp('settled_at', { withTimezone: true }),
  },
  (t) => [
    index('tester_feedback_user_id_idx').on(t.userId),
    check('tester_feedback_kind_known', oneOf(t.kind, keysOf(FEEDBACK_KINDS))),
    check(
      'tester_feedback_state_known',
      oneOf(t.state, keysOf(FEEDBACK_STATES)),
    ),
    check(
      'tester_feedback_screen_known',
      oneOf(t.screen, keysOf(USAGE_SCREENS)),
    ),
    check('tester_feedback_platform_known', oneOf(t.platform, USAGE_PLATFORMS)),
    check(
      'tester_feedback_says_something',
      sql`${t.text} is not null or ${t.picture} is not null`,
    ),
    // A question the assistant missed (#1715), never its answer's figures.
    check(
      'tester_feedback_answer_in_words',
      sql`${t.kind} <> 'answer' or (${t.text} is not null and ${t.picture} is null)`,
    ),
    check('tester_feedback_text_encrypted', sql`${t.text} like 'enc:v1:%'`),
    check(
      'tester_feedback_picture_encrypted',
      sql`${t.picture} like 'enc:v1:%'`,
    ),
    check(
      'tester_feedback_picture_size',
      sql`char_length(${t.picture}) <= ${sql.raw(String(PICTURE_MAX_LENGTH))}`,
    ),
    check(
      'tester_feedback_app_version_short',
      sql`char_length(${t.appVersion}) between 1 and ${sql.raw(String(FEEDBACK_VERSION_MAX))}`,
    ),
    check(
      'tester_feedback_device_short',
      sql`char_length(${t.device}) between 1 and ${sql.raw(String(FEEDBACK_DEVICE_MAX))}`,
    ),
    check(
      'tester_feedback_settled_when_done',
      sql`(${t.state} = 'done') = (${t.settledAt} is not null)`,
    ),
  ],
)
