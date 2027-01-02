import { sql } from 'drizzle-orm'
import {
  check,
  date,
  pgTable,
  smallint,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { accountsTable } from './accounts.schema'

/** The highest yearly rate taken, in basis points (20 %). */
export const SAVINGS_RATE_MAX_BPS = 2_000

/**
 * The yearly rate of a savings account (#2001), typed by hand, from a day
 * on: the rate of a day is the row with the latest `effectiveFrom` on or
 * before it, so a new rate never rewrites the interest of the days before.
 *
 * Database rule (migration 0155): savings accounts only.
 */
export const savingsRatesTable = pgTable(
  'savings_rates',
  {
    ...coreColumns,
    userId: ownerColumn(),
    accountId: uuid('account_id')
      .notNull()
      .references(() => accountsTable.id, { onDelete: 'cascade' }),
    effectiveFrom: date('effective_from', { mode: 'string' }).notNull(),
    /** In basis points: 170 = 1,7 %. */
    bps: smallint('bps').notNull(),
  },
  (t) => [
    unique('savings_rates_account_day_unique').on(
      t.userId,
      t.accountId,
      t.effectiveFrom,
    ),
    check('savings_rates_bps_range', sql`${t.bps} between 0 and 2000`),
  ],
)
