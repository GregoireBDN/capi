import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  check,
  date,
  index,
  pgTable,
  smallint,
  unique,
  uuid,
} from 'drizzle-orm/pg-core'
import { categoriesTable } from '#/categories/categories.schema'
import { coreColumns } from '#/database/schema/core.schema'
import { contactsTable } from './contacts.schema'

/**
 * A category shared with a contact (#1879): « 60-40 sur toutes les
 * courses ». Every expense booked in it from `startsOn` on gets their
 * receivable (`origin = category`, `applyCategoryShares`), unless it has a
 * share of its own, is « Juste pour moi », or is the charge of a
 * subscription that says otherwise. Changing the part changes the expenses
 * to come only.
 *
 * Database rules (migrations 0149 and 0150): an expense category only, never one that
 * fills a fuel pot, and the parts of one category never exceed the whole.
 */
export const categorySharesTable = pgTable(
  'category_shares',
  {
    ...coreColumns,
    userId: ownerColumn(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categoriesTable.id, { onDelete: 'cascade' }),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contactsTable.id, { onDelete: 'restrict' }),
    /** Their part in basis points (4000 = 40 %). */
    bps: smallint('bps').notNull(),
    /** The first month shared, as its first day. */
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
  },
  (t) => [
    unique('category_shares_category_contact_unique').on(
      t.userId,
      t.categoryId,
      t.contactId,
    ),
    index().on(t.contactId),
    check(
      'category_shares_bps_range',
      sql`${t.bps} >= 1 and ${t.bps} <= 10000`,
    ),
    check(
      'category_shares_starts_on_month',
      sql`extract(day from ${t.startsOn}) = 1`,
    ),
  ],
)

export type SelectCategoryShare = typeof categorySharesTable.$inferSelect
