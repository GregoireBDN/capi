import { eq, inArray, lte, min } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { targetsInEffect } from '#/budgets'
import * as schema from '#/database/schema'
import {
  accountsTable,
  type AccountType,
  budgetsTable,
  categoriesTable,
  transactionsTable,
} from '#/database/schema'
import {
  type SpendingKind,
  type SpendingTrendSeriesDto,
} from './dto/spending.dto'

import type { CategoryIcon } from '#/categories'
import { monthStart } from '#/common/calendar'

/** The rows of « Où va l'argent » and what their keys name (`SpendingService`). */

export type Db = PostgresJsDatabase<typeof schema>

/** Key of the expenses without a category in the per-month aggregates. */
export const UNCATEGORIZED = 'uncategorized'
export const OTHER = 'other'

/** One row's amount (a category, an account, the uncategorized bucket) in one month. */
export interface MonthlyRow {
  month: string
  /** Category id (account id for savings), or `UNCATEGORIZED`. */
  key: string
  spentCents: number
  count: number
  oneOffCents: number
  oneOffCount: number
  /** Savings: paid in and taken out (positive cents); 0 for the other kinds. */
  inCents: number
  outCents: number
}

/** What a row's key names: a category, or an account (savings). */
export interface RowInfo {
  categoryId: string | null
  accountId: string | null
  accountType: AccountType | null
  slug: string | null
  name: string
  color: string | null
  icon: CategoryIcon | null
}

export interface Scope {
  accountId?: string
  includeOneOffs: boolean
}

/**
 * An account's look in « Épargne » rows (#410): the Épargne page's colours
 * (#407, Livrets emerald, Placements violet) and an icon per type.
 */
export const SAVINGS_COLOR = '#10b981'
export const INVESTMENTS_COLOR = '#8b5cf6'
export const ACCOUNT_ICON: Partial<Record<AccountType, CategoryIcon>> = {
  savings: 'piggy-bank',
  brokerage: 'trending-up',
  securities: 'trending-up',
  life_insurance: 'shield',
  employee_savings: 'briefcase',
  crypto: 'coins',
}

/** Sum of values over the given months, missing months counting as 0. */
export function sumOver(
  values: Map<string, number> | undefined,
  months: string[],
) {
  if (!values) return 0
  return months.reduce((sum, month) => sum + (values.get(month) ?? 0), 0)
}

/** Average in whole cents, or null over no month at all. */
export function average(total: number, months: number): number | null {
  return months > 0 ? Math.round(total / months) : null
}

export function seriesOf(
  key: string,
  category: RowInfo | undefined,
  valuesCents: number[],
): SpendingTrendSeriesDto {
  return {
    key,
    type: category?.accountId
      ? 'account'
      : category
        ? 'category'
        : 'uncategorized',
    categoryId: category?.categoryId ?? null,
    accountId: category?.accountId ?? null,
    slug: category?.slug ?? null,
    name: category?.name ?? null,
    color: category?.color ?? null,
    icon: category?.icon ?? null,
    valuesCents,
    totalCents: valuesCents.reduce((sum, value) => sum + value, 0),
  }
}

/** Budget target of each category in `month`, positive cents. */
export async function budgetTargets(
  executor: Db,
  month: string,
): Promise<Map<string, number>> {
  const rows = await executor
    .select({
      id: budgetsTable.id,
      categoryId: budgetsTable.categoryId,
      effectiveFrom: budgetsTable.effectiveFrom,
      monthlyTargetCents: budgetsTable.monthlyTargetCents,
      note: budgetsTable.note,
    })
    .from(budgetsTable)
    .where(lte(budgetsTable.effectiveFrom, monthStart(month)))
  return new Map(
    [...targetsInEffect(rows, month)].map(([id, row]) => [
      id,
      row.monthlyTargetCents,
    ]),
  )
}

/** Month of the earliest transaction (any kind) in scope, or null. */
export async function firstMonthOf(
  executor: Db,
  accountId: string | undefined,
) {
  const t = transactionsTable
  const [row] = await executor
    .select({ first: min(t.bookingDate) })
    .from(t)
    .where(accountId === undefined ? undefined : eq(t.accountId, accountId))
  return row?.first ? row.first.slice(0, 7) : null
}

/** What each key names: categories, or accounts for savings. */
export async function rowInfos(
  executor: Db,
  kind: SpendingKind,
  keys: string[],
): Promise<Map<string, RowInfo>> {
  const ids = keys.filter((key) => key !== UNCATEGORIZED && key !== OTHER)
  if (ids.length === 0) return new Map()
  if (kind === 'savings') {
    const rows = await executor
      .select({
        id: accountsTable.id,
        name: accountsTable.name,
        type: accountsTable.type,
      })
      .from(accountsTable)
      .where(inArray(accountsTable.id, ids))
    return new Map(
      rows.map((row) => [
        row.id,
        {
          categoryId: null,
          accountId: row.id,
          accountType: row.type,
          slug: null,
          name: row.name,
          color: row.type === 'savings' ? SAVINGS_COLOR : INVESTMENTS_COLOR,
          icon: ACCOUNT_ICON[row.type] ?? 'landmark',
        },
      ]),
    )
  }
  const rows = await executor
    .select({
      id: categoriesTable.id,
      slug: categoriesTable.slug,
      name: categoriesTable.name,
      color: categoriesTable.color,
      icon: categoriesTable.icon,
    })
    .from(categoriesTable)
    .where(inArray(categoriesTable.id, ids))
  return new Map(
    rows.map((row) => [
      row.id,
      {
        categoryId: row.id,
        accountId: null,
        accountType: null,
        slug: row.slug,
        name: row.name,
        color: row.color,
        icon: row.icon,
      },
    ]),
  )
}
