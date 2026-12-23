import { and, eq, gte, lt, lte, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { blankInJob } from '#/database/schema/encrypted'
import {
  budgetsTable,
  categoriesTable,
  recurringItemsTable,
  transactionLinesView,
} from '#/database/schema'
import { monthStart, shiftMonth } from '#/common/calendar'
import type { BudgetRow, TargetRow } from './budget-math'
import type { BudgetPrepaidDto } from './dto/budget.dto'
import type { IncomeCredit } from './income'

/**
 * What the budget pages read from the database, and the small helpers they
 * share (#973: split out of `budgets.service.ts`).
 */

export type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

export interface CategoryInfo {
  id: string
  slug: string
  name: string
  color: string | null
  icon: (typeof categoriesTable.$inferSelect)['icon']
  kind: 'expense' | 'income' | 'transfer'
  /** Archived categories get no suggestion unless they have a target. */
  archivedAt: Date | null
}

/** Spending of one category (null = uncategorized) in one month. */
export interface SpendingRow {
  month: string
  categoryId: string | null
  /** Positive cents: −Σ amount of the `expense` transactions. */
  spentCents: number
  spentExcludingOneOffsCents: number
  /** Positive cents before what others owe or repaid on them (#359). */
  grossSpentCents: number
}

/** Income of one category (null = uncategorized) in one month. */
export interface IncomeRow {
  month: string
  categoryId: string | null
  /** Signed cents: Σ amount of the `income` lines (positive when received). */
  receivedCents: number
}

/** `-coalesce(sum(amount) [filter (where ...)], 0)` as a JS number of cents. */
function spentSum(condition?: SQL) {
  const amount = transactionLinesView.amountCents
  const sum = condition
    ? sql`sum(${amount}) filter (where ${condition})`
    : sql`sum(${amount})`
  return sql<number>`(-coalesce(${sum}, 0))::bigint`.mapWith(Number)
}

export const budgetColumns = {
  id: budgetsTable.id,
  categoryId: budgetsTable.categoryId,
  effectiveFrom: budgetsTable.effectiveFrom,
  monthlyTargetCents: budgetsTable.monthlyTargetCents,
  note: budgetsTable.note,
  tracked: budgetsTable.tracked,
}

/** The budget rows in effect whose category is of `kind`. */
export function ofKind<T extends { categoryId: string }>(
  targets: Map<string, T>,
  categories: Map<string, CategoryInfo>,
  kind: 'expense' | 'income',
): Map<string, T> {
  return new Map(
    [...targets].filter(([id]) => categories.get(id)?.kind === kind),
  )
}

export function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

/** The `expense` lines booked from `first` to `last` (months). */
function expenseLinesIn(first: string, last: string): SQL | undefined {
  const t = transactionLinesView
  return and(
    eq(t.kind, 'expense'),
    gte(t.bookingDate, monthStart(first)),
    lt(t.bookingDate, monthStart(shiftMonth(last, 1))),
  )
}

/**
 * Every budget row that can be in effect up to `last` (a small table). A
 * job reads them without their note (#1373).
 */
export function budgetRows(
  executor: Executor,
  last: string,
): Promise<BudgetRow[]> {
  return executor
    .select({ ...budgetColumns, note: blankInJob(budgetsTable.note) })
    .from(budgetsTable)
    .where(lte(budgetsTable.effectiveFrom, monthStart(last)))
}

/** The same rows without their note, which a job cannot read (#1368). */
export function targetRows(
  executor: Executor,
  last: string,
): Promise<TargetRow[]> {
  return executor
    .select({
      categoryId: budgetsTable.categoryId,
      effectiveFrom: budgetsTable.effectiveFrom,
      monthlyTargetCents: budgetsTable.monthlyTargetCents,
    })
    .from(budgetsTable)
    .where(lte(budgetsTable.effectiveFrom, monthStart(last)))
}

/** Spending per month and category (null = uncategorized), `first`–`last`. */
export function spending(
  executor: Executor,
  first: string,
  last: string,
): Promise<SpendingRow[]> {
  // Lines: a split transaction counts in each of its categories.
  const t = transactionLinesView
  const month = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
  return executor
    .select({
      month,
      categoryId: t.categoryId,
      spentCents: spentSum(),
      spentExcludingOneOffsCents: spentSum(eq(t.isOneOff, false)),
      grossSpentCents:
        sql<number>`(-coalesce(sum(${t.grossAmountCents}), 0))::bigint`.mapWith(
          Number,
        ),
    })
    .from(t)
    .where(expenseLinesIn(first, last))
    .groupBy(month, t.categoryId)
}

/** A month's spending per category, and the part noted by hand. */
export function envelopeSpending(executor: Executor, month: string) {
  // Lines: a split transaction counts in each of its categories.
  const t = transactionLinesView
  return executor
    .select({
      categoryId: t.categoryId,
      spentCents: spentSum(),
      manualCents: spentSum(eq(t.manual, true)),
    })
    .from(t)
    .where(expenseLinesIn(month, month))
    .groupBy(t.categoryId)
}

/** Income per month and category (null = uncategorized), `first`–`last`. */
export function income(
  executor: Executor,
  first: string,
  last: string,
): Promise<IncomeRow[]> {
  // Lines: a split transaction counts in each of its categories; only
  // `income`, so transfers and refunds filed in expenses never count.
  const t = transactionLinesView
  const month = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
  return executor
    .select({
      month,
      categoryId: t.categoryId,
      receivedCents:
        sql<number>`coalesce(sum(${t.amountCents}), 0)::bigint`.mapWith(Number),
    })
    .from(t)
    .where(
      and(
        eq(t.kind, 'income'),
        gte(t.bookingDate, monthStart(first)),
        lt(t.bookingDate, monthStart(shiftMonth(last, 1))),
      ),
    )
    .groupBy(month, t.categoryId)
}

/** Confirmed recurring credits with a category (salary, benefits). */
export async function incomeCredits(
  executor: Executor,
): Promise<IncomeCredit[]> {
  const r = recurringItemsTable
  const rows = await executor
    .select({
      categoryId: r.categoryId,
      name: blankInJob(r.name),
      cadence: sql<
        IncomeCredit['cadence']
      >`coalesce(${r.cadenceOverride}, ${r.cadence})`,
      typicalAmountCents: r.typicalAmountCents,
      lastSeenDate: r.lastSeenDate,
      nextExpectedDate: r.nextExpectedDate,
      endedOn: r.endedOn,
    })
    .from(r)
    .where(and(eq(r.status, 'confirmed'), eq(r.direction, 'credit')))
  return rows.flatMap((row) =>
    row.categoryId === null ? [] : [{ ...row, categoryId: row.categoryId }],
  )
}

/**
 * Prepaid subscription payments (#314) of `month` per category: they count
 * in its spending, the budget page names them.
 */
export async function prepaid(
  executor: Executor,
  month: string,
): Promise<Map<string, BudgetPrepaidDto[]>> {
  const t = transactionLinesView
  const rows = await executor
    .select({
      categoryId: t.categoryId,
      recurringItemId: recurringItemsTable.id,
      name: blankInJob(recurringItemsTable.name),
      termMonths: recurringItemsTable.termMonths,
      amountCents: spentSum(),
    })
    .from(t)
    .innerJoin(recurringItemsTable, eq(recurringItemsTable.id, t.prepaidItemId))
    .where(expenseLinesIn(month, month))
    .groupBy(
      t.categoryId,
      recurringItemsTable.id,
      recurringItemsTable.name,
      recurringItemsTable.termMonths,
    )
  const result = new Map<string, BudgetPrepaidDto[]>()
  // Names are under the user's key (#839): sorted here, not in SQL.
  rows.sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'fr') ||
      a.recurringItemId.localeCompare(b.recurringItemId),
  )
  for (const row of rows) {
    if (row.categoryId === null || row.termMonths === null) continue
    if (row.amountCents <= 0) continue
    const list = result.get(row.categoryId) ?? []
    list.push({
      recurringItemId: row.recurringItemId,
      name: row.name,
      amountCents: row.amountCents,
      termMonths: row.termMonths,
    })
    result.set(row.categoryId, list)
  }
  return result
}

export async function categories(
  executor: Executor,
): Promise<Map<string, CategoryInfo>> {
  const rows = await executor
    .select({
      id: categoriesTable.id,
      slug: categoriesTable.slug,
      name: categoriesTable.name,
      color: categoriesTable.color,
      icon: categoriesTable.icon,
      kind: categoriesTable.kind,
      archivedAt: categoriesTable.archivedAt,
    })
    .from(categoriesTable)
  return new Map(rows.map((row) => [row.id, row]))
}
