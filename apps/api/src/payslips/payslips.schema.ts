import { sql } from 'drizzle-orm'
import {
  bigint,
  char,
  check,
  date,
  foreignKey,
  integer,
  numeric,
  pgTable,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { userText } from '#/database/schema/encrypted'
import { ownerColumn } from '#/database/schema/owner'
import { transactionsTable } from '#/transactions/transactions.schema'
import { PAYSLIP_LINE_GROUPS, PAYSLIP_LINE_LABEL_MAX } from './payslip-lines'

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
    /**
     * As written by the owner, trimmed. Encrypted with the server's key
     * (#569), then under the user's own key once they moved (#839): never
     * compared in SQL.
     */
    employer: userText('payslips', 'employer', {
      serverKey: true,
      blindIndex: 'employer_hash',
      userIndex: 'employer_hash',
      indexExact: true,
    }).notNull(),
    /**
     * Keyed hash of `employer` (`payslipEmployerHash`): the server's blind
     * index, then under the user's key once they moved (#839).
     */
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
    /** The withholding rate, percent (`5.3000`); unknown when typed by hand. */
    incomeTaxRate: numeric('income_tax_rate', { precision: 7, scale: 4 }),
    /** « Ch. patronales » of the month (#842), meal vouchers included. */
    employerChargesCents: bigint('employer_charges_cents', { mode: 'number' }),
    /** « Coût Global » of the month: gross + the employer's charges. */
    employerCostCents: bigint('employer_cost_cents', { mode: 'number' }),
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
      'payslips_income_tax_rate_percent',
      sql`${t.incomeTaxRate} is null or (${t.incomeTaxRate} >= 0 and ${t.incomeTaxRate} <= 100)`,
    ),
    check(
      'payslips_employer_cost_covers_gross',
      sql`${t.employerCostCents} is null or ${t.employerCostCents} >= ${t.grossCents}`,
    ),
    check(
      'payslips_paid_near_month',
      sql`case when ${t.payMonth} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then ${t.paidOn} >= make_date(left(${t.payMonth}, 4)::int, right(${t.payMonth}, 2)::int, 1) - 31 and ${t.paidOn} < make_date(left(${t.payMonth}, 4)::int, right(${t.payMonth}, 2)::int, 1) + interval '3 months' end`,
    ),
  ],
)

/**
 * The printed lines of a payslip (#842): each contribution with its base,
 * rates and both parts, the mutuelle, the meal vouchers, the reliefs.
 * Information only, like the payslip; written and replaced with it, deleted
 * with it. Rates are exact decimals (percent, or a unit price for meal
 * vouchers), amounts integer cents: the employee's part positive when paid,
 * negative when deducted; the employer's negative for a relief only.
 */
export const payslipLinesTable = pgTable(
  'payslip_lines',
  {
    ...coreColumns,
    userId: ownerColumn(),
    payslipId: uuid('payslip_id').notNull(),
    /** Order on the paper, from 0. */
    position: integer('position').notNull(),
    group: varchar('line_group', { length: 24 }).notNull(),
    label: varchar('label', { length: PAYSLIP_LINE_LABEL_MAX }).notNull(),
    baseCents: bigint('base_cents', { mode: 'number' }),
    employeeRate: numeric('employee_rate', { precision: 10, scale: 4 }),
    employeeCents: bigint('employee_cents', { mode: 'number' }),
    employerRate: numeric('employer_rate', { precision: 10, scale: 4 }),
    employerCents: bigint('employer_cents', { mode: 'number' }),
  },
  (t) => [
    // A payslip's own lines only, gone with it.
    foreignKey({
      name: 'payslip_lines_payslip_owner_fk',
      columns: [t.payslipId, t.userId],
      foreignColumns: [payslipsTable.id, payslipsTable.userId],
    }).onDelete('cascade'),
    unique('payslip_lines_position_unique').on(
      t.userId,
      t.payslipId,
      t.position,
    ),
    check('payslip_lines_position_not_negative', sql`${t.position} >= 0`),
    check(
      'payslip_lines_group_known',
      sql.raw(
        `"line_group" in (${PAYSLIP_LINE_GROUPS.map((g) => `'${g}'`).join(', ')})`,
      ),
    ),
    check('payslip_lines_label_not_blank', sql`btrim(${t.label}) <> ''`),
    // A line takes, gives or charges something.
    check(
      'payslip_lines_has_amount',
      sql`${t.employeeCents} is not null or ${t.employerCents} is not null`,
    ),
    // Only a relief lowers the employer's charges.
    check(
      'payslip_lines_employer_negative_only_relief',
      sql`${t.employerCents} is null or ${t.employerCents} >= 0 or ${t.group} = 'relief'`,
    ),
    check(
      'payslip_lines_rates_not_negative',
      sql`(${t.employeeRate} is null or ${t.employeeRate} >= 0) and (${t.employerRate} is null or ${t.employerRate} >= 0)`,
    ),
  ],
)

export type SelectPayslipLine = typeof payslipLinesTable.$inferSelect

export type SelectPayslip = typeof payslipsTable.$inferSelect
export type InsertPayslip = typeof payslipsTable.$inferInsert
