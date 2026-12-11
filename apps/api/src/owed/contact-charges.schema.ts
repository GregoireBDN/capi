import { ownerColumn } from '#/database/schema/owner'
import { sql } from 'drizzle-orm'
import {
  bigint,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  uuid,
} from 'drizzle-orm/pg-core'
import { categoriesTable } from '#/categories/categories.schema'
import { userText } from '#/database/schema/encrypted'
import { coreColumns } from '#/database/schema/core.schema'
import { contactsTable } from './contacts.schema'

/** Longest name of a charge paid by a contact. */
export const CONTACT_CHARGE_NAME_MAX = 255

/**
 * A charge a contact pays every month from her own account, of which the
 * owner owes his part (#1027: the gym she pays, half of it his). No account
 * of his ever sees it, so it is not a recurring item: on each due day Capi
 * writes what « Quelqu’un a payé pour moi » writes (a manual expense without
 * an account holding his part, and its `i_owe` receivable with the bill
 * beside), once per occurrence (`transactions.contact_charge_id` +
 * `contact_charge_on`, unique).
 */
export const contactChargesTable = pgTable(
  'contact_charges',
  {
    ...coreColumns,
    userId: ownerColumn(),
    contactId: uuid('contact_id')
      .notNull()
      .references(() => contactsTable.id, { onDelete: 'restrict' }),
    /** Under the user's key (#839); the label of each debt written. */
    name: userText('contact_charges', 'name', {
      maxLength: CONTACT_CHARGE_NAME_MAX,
    }).notNull(),
    /**
     * The name as each debt's bank label and merchant, under the user's key
     * for those columns of `transactions`: the job that writes the debts
     * runs without the key (#839, as `recurring_items.expected_raw_label`).
     * Null while the name is clear.
     */
    expectedRawLabel: text('expected_raw_label'),
    expectedMerchant: text('expected_merchant'),
    /** An expense category; null once deleted (the debts then need review). */
    categoryId: uuid('category_id').references(() => categoriesTable.id, {
      onDelete: 'set null',
    }),
    /** What she pays each month, positive cents. */
    billCents: bigint('bill_cents', { mode: 'number' }).notNull(),
    /** The owner's part of it, positive cents, at most the bill. */
    partCents: bigint('part_cents', { mode: 'number' }).notNull(),
    /** Day of the month (31: the last day of every month). */
    dayOfMonth: smallint('day_of_month').notNull(),
    /** No debt before this day. */
    startsOn: date('starts_on', { mode: 'string' }).notNull(),
    /** « Arrêter »: the first day no debt is written any more. */
    endedOn: date('ended_on', { mode: 'string' }),
    /**
     * Latest occurrence written (or skipped), so a debt deleted by hand
     * never comes back.
     */
    chargedThrough: date('charged_through', { mode: 'string' }),
  },
  (t) => [
    index().on(t.contactId),
    check('contact_charges_bill_positive', sql`${t.billCents} > 0`),
    check(
      'contact_charges_part_within_bill',
      sql`${t.partCents} > 0 and ${t.partCents} <= ${t.billCents}`,
    ),
    check(
      'contact_charges_day_range',
      sql`${t.dayOfMonth} >= 1 and ${t.dayOfMonth} <= 31`,
    ),
    check(
      'contact_charges_ends_after_start',
      sql`${t.endedOn} is null or ${t.endedOn} > ${t.startsOn}`,
    ),
  ],
)

export type SelectContactCharge = typeof contactChargesTable.$inferSelect
