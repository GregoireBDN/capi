import { sql } from 'drizzle-orm'
import {
  bigint,
  char,
  check,
  date,
  pgTable,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { encryptedText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'
import { transactionsTable } from '#/transactions/transactions.schema'

/** Longest employer name. */
export const PAYSLIP_EMPLOYER_MAX = 80

/**
 * A month's payslip (#791, epic #788): what the pay was before it reached the
 * bank. Information only, **never income**: the salary is the bank row it
 * may be linked to, and nothing that reads balances, `transaction_lines`,
 * budgets, statistics or the forecast reads this table. Amounts are integer
 * cents, all ≥ 0; the employer is encrypted (#569) and kept unique per month
 * through its blind index.
 */
export const payslipsTable = pgTable(
  'payslips',
  {
    ...coreColumns,
    userId: ownerColumn(),
    /** The month the pay is for, `YYYY-MM`. */
    payMonth: varchar('pay_month', { length: 7 }).notNull(),
    /** As written by the owner, trimmed. Encrypted: never compared in SQL. */
    employer: encryptedText('payslips', 'employer', {
      blindIndex: 'employer_hash',
    }).notNull(),
    /** Blind index of `employer` (`payslipEmployerHash`). */
    employerHash: char('employer_hash', { length: 64 }).notNull(),
    /** « Salaire brut ». */
    grossCents: bigint('gross_cents', { mode: 'number' }).notNull(),
    /** « Net à payer avant impôt sur le revenu ». */
    netBeforeTaxCents: bigint('net_before_tax_cents', {
      mode: 'number',
    }).notNull(),
    /** « Impôt sur le revenu prélevé à la source ». */
    incomeTaxCents: bigint('income_tax_cents', { mode: 'number' }).notNull(),
    /** « Net payé », what reaches the bank. */
    netPaidCents: bigint('net_paid_cents', { mode: 'number' }).notNull(),
    /** « Net imposable » (« Montant net social » aside), for the tax return. */
    netTaxableCents: bigint('net_taxable_cents', { mode: 'number' }).notNull(),
    /** Calendar day the pay was paid. */
    paidOn: date('paid_on', { mode: 'string' }).notNull(),
    /**
     * The salary's bank row, linked by the owner (proposed, never linked
     * silently): money in of exactly `net_paid`. Deleting it unlinks.
     */
    transactionId: uuid('transaction_id').references(
      () => transactionsTable.id,
      { onDelete: 'set null' },
    ),
  },
  (t) => [
    unique('payslips_id_owner_unique').on(t.id, t.userId),
    // One payslip per employer and month.
    unique('payslips_employer_month_unique').on(
      t.userId,
      t.employerHash,
      t.payMonth,
    ),
    // One payslip per bank row.
    uniqueIndex('payslips_transaction_unique')
      .on(t.userId, t.transactionId)
      .where(sql`${t.transactionId} is not null`),
    check(
      'payslips_pay_month_format',
      sql`${t.payMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`,
    ),
    check('payslips_gross_positive', sql`${t.grossCents} > 0`),
    check(
      'payslips_amounts_not_negative',
      sql`${t.netBeforeTaxCents} >= 0 and ${t.incomeTaxCents} >= 0 and ${t.netPaidCents} >= 0 and ${t.netTaxableCents} >= 0`,
    ),
    check(
      'payslips_net_within_gross',
      sql`${t.netPaidCents} <= ${t.grossCents} and ${t.netBeforeTaxCents} <= ${t.grossCents}`,
    ),
    check(
      'payslips_tax_within_net',
      sql`${t.incomeTaxCents} <= ${t.netBeforeTaxCents}`,
    ),
    check(
      'payslips_paid_near_month',
      sql`case when ${t.payMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then ${t.paidOn} >= make_date(left(${t.payMonth}, 4)::int, right(${t.payMonth}, 2)::int, 1) - 31 and ${t.paidOn} < make_date(left(${t.payMonth}, 4)::int, right(${t.payMonth}, 2)::int, 1) + interval '3 months' end`,
    ),
  ],
)

export type SelectPayslip = typeof payslipsTable.$inferSelect
export type InsertPayslip = typeof payslipsTable.$inferInsert
