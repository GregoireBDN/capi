import { type AnyColumn, sql } from 'drizzle-orm'
import {
  check,
  date,
  foreignKey,
  integer,
  pgTable,
  primaryKey,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
import {
  CAUSES_OF,
  keysOf,
  USAGE_BLOCKS,
  USAGE_GESTURES,
  USAGE_PLATFORMS,
  USAGE_SCREENS,
  type UsageBlock,
  type UsageCause,
  type UsagePlatform,
  type UsageScreen,
} from '@capi/shared/usage'
import { usersTable } from '#/user/user.schema'

/** Constant names only (`@capi/shared/usage`), never anything typed. */
const listed = (names: readonly string[]) =>
  sql.raw(names.map((name) => `'${name}'`).join(', '))

const oneOf = (column: AnyColumn, names: readonly string[]) =>
  sql`${column} in (${listed(names)})`

/** `(block, cause)` pairs a blockage may have. */
const PAIRS = sql.raw(
  keysOf(CAUSES_OF)
    .flatMap((block) =>
      CAUSES_OF[block].map((cause) => `('${block}', '${cause}')`),
    )
    .join(', '),
)

/**
 * The testers' counters (#1523): what the admin site reads to know who tested
 * Capi, for how long and what stopped them. Only testers are counted
 * (`users.tester_since`), and none who refused (`users.usage_refused_at`):
 * the database refuses their rows and removes those there (triggers).
 *
 * The names come from closed lists the database checks, so no amount, label,
 * file or typed text can be written. No row says at what time: a day, a week,
 * nothing finer, hence no `created_at` / `updated_at`.
 *
 * Like the identity tables, outside row-level security (ADR 0009 § 1): they
 * are written for a user who is signing in and read by the admin.
 */

/** Seconds a tester had Capi in front of them, per day. Kept 3 months. */
export const usageDaysTable = pgTable(
  'usage_days',
  {
    userId: uuid('user_id').notNull(),
    /** Europe/Paris. */
    day: date('day', { mode: 'string' }).notNull(),
    platform: text('platform').$type<UsagePlatform>().notNull(),
    seconds: integer('seconds').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day, t.platform] }),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [usersTable.id],
    }).onDelete('cascade'),
    check('usage_days_platform_known', oneOf(t.platform, USAGE_PLATFORMS)),
    check('usage_days_seconds_in_a_day', sql`${t.seconds} between 0 and 86400`),
  ],
)

/** What stopped a tester, on which page and why, per day. Kept 3 months. */
export const usageBlocksTable = pgTable(
  'usage_blocks',
  {
    userId: uuid('user_id').notNull(),
    /** Europe/Paris. */
    day: date('day', { mode: 'string' }).notNull(),
    block: text('block').$type<UsageBlock>().notNull(),
    screen: text('screen').$type<UsageScreen>().notNull(),
    cause: text('cause').$type<UsageCause>().notNull(),
    times: integer('times').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.day, t.block, t.screen, t.cause] }),
    foreignKey({
      columns: [t.userId],
      foreignColumns: [usersTable.id],
    }).onDelete('cascade'),
    check('usage_blocks_screen_known', oneOf(t.screen, keysOf(USAGE_SCREENS))),
    check(
      'usage_blocks_cause_of_block',
      sql`(${t.block}, ${t.cause}) in (${PAIRS})`,
    ),
    check('usage_blocks_times_positive', sql`${t.times} > 0`),
  ],
)

/**
 * How many testers opened a page or did a gesture in a week, without saying
 * who: the device tells « the first time this week », the count goes up by
 * one, and nothing is kept that leads back to anyone. Kept 13 months.
 */
export const usageCountsTable = pgTable(
  'usage_counts',
  {
    /** The week's Monday, Europe/Paris. */
    week: date('week', { mode: 'string' }).notNull(),
    kind: text('kind').$type<'screen' | 'gesture'>().notNull(),
    name: text('name').notNull(),
    platform: text('platform').$type<UsagePlatform>().notNull(),
    people: integer('people').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.week, t.kind, t.name, t.platform] }),
    check('usage_counts_week_monday', sql`extract(isodow from ${t.week}) = 1`),
    check('usage_counts_platform_known', oneOf(t.platform, USAGE_PLATFORMS)),
    check(
      'usage_counts_name_known',
      sql`(${t.kind} = 'screen' and ${oneOf(t.name, keysOf(USAGE_SCREENS))}) or (${t.kind} = 'gesture' and ${oneOf(t.name, keysOf(USAGE_GESTURES))})`,
    ),
    check('usage_counts_people_positive', sql`${t.people} > 0`),
  ],
)
