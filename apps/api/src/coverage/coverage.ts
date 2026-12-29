import { and, count, eq, isNotNull, lte, max, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as schema from '#/database/schema'
import {
  bankBookingDate,
  bankConnectionAccountsTable,
  importsTable,
  transactionsTable,
} from '#/database/schema'
import { type MonthPeriod, monthPeriod } from './period'
import { monthOf, monthsUntil, parisToday } from '#/common/calendar'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
export type Executor = Db | Tx

/**
 * Date the data is complete up to, per account and overall.
 *
 * For an account: the later of its latest booked transaction and the end of
 * its latest committed import (a statement may end on days without any
 * row), or the last day its bank connection read (#1313), never after today in Europe/Paris (a deferred card debit can be
 * booked ahead). Overall: the latest of the accounts, so one account
 * imported less often (a savings account with a few transfers a year) does
 * not hold back the figures of the others. Investment accounts, valued by
 * snapshots, have no transactions and do not count. Expenses noted by hand
 * (`manual`) do not count either: an expense noted today must not make the
 * month look imported.
 */
export async function dataUntilByAccount(
  executor: Executor,
  now: Date = new Date(),
): Promise<Map<string, string>> {
  const t = transactionsTable
  const i = importsTable
  const f = bankConnectionAccountsTable
  const [booked, imported, read] = await Promise.all([
    executor
      .select({
        // Bank rows only: always on an account.
        accountId: sql<string>`${t.accountId}`.as('account_id'),
        last: sql<string | null>`max(${bankBookingDate})`,
      })
      .from(t)
      .where(eq(t.manual, false))
      .groupBy(t.accountId),
    executor
      .select({ accountId: i.accountId, last: max(i.periodEnd) })
      .from(i)
      .where(and(isNotNull(i.committedAt), isNotNull(i.periodEnd)))
      .groupBy(i.accountId),
    executor
      .select({
        accountId: sql<string>`${f.accountId}`.as('account_id'),
        last: f.lastReadOn,
      })
      .from(f)
      .where(isNotNull(f.lastReadOn)),
  ])
  const today = parisToday(now)
  const result = new Map<string, string>()
  for (const { accountId, last } of [...booked, ...imported, ...read]) {
    if (last === null) continue
    const capped = last < today ? last : today
    const known = result.get(accountId)
    if (known === undefined || capped > known) result.set(accountId, capped)
  }
  return result
}

/**
 * Day (Europe/Paris) of the latest committed import per account. A statement
 * exported after a month end covers that month even when its last row is
 * older (a savings account without any movement).
 */
export async function lastImportDayByAccount(
  executor: Executor,
): Promise<Map<string, string>> {
  const i = importsTable
  const rows = await executor
    .select({ accountId: i.accountId, last: max(i.committedAt) })
    .from(i)
    .where(isNotNull(i.committedAt))
    .groupBy(i.accountId)
  return new Map(
    rows.flatMap(({ accountId, last }) =>
      last === null ? [] : [[accountId, parisToday(last)] as const],
    ),
  )
}

/** Latest day with data, overall or for one account (see above). */
export async function dataUntil(
  executor: Executor,
  { accountId, now = new Date() }: { accountId?: string; now?: Date } = {},
): Promise<string | null> {
  const t = transactionsTable
  const i = importsTable
  const f = bankConnectionAccountsTable
  const [[booked], [imported], [read]] = await Promise.all([
    executor
      .select({ last: sql<string | null>`max(${bankBookingDate})` })
      .from(t)
      .where(
        and(
          eq(t.manual, false),
          accountId === undefined ? undefined : eq(t.accountId, accountId),
        ),
      ),
    executor
      .select({ last: sql<string | null>`max(${i.periodEnd})` })
      .from(i)
      .where(
        and(
          isNotNull(i.committedAt),
          accountId === undefined ? undefined : eq(i.accountId, accountId),
        ),
      ),
    executor
      .select({ last: max(f.lastReadOn) })
      .from(f)
      .where(accountId === undefined ? undefined : eq(f.accountId, accountId)),
  ])
  const candidates = [booked?.last, imported?.last, read?.last].filter(
    (day): day is string => typeof day === 'string',
  )
  if (candidates.length === 0) return null
  const latest = candidates.reduce((a, b) => (a > b ? a : b))
  const today = parisToday(now)
  return latest < today ? latest : today
}

/**
 * Period of `month` (or of the default month when absent) for the data in
 * scope: one call for every page that compares months.
 */
export async function resolvePeriod(
  executor: Executor,
  month: string | undefined,
  { accountId, now = new Date() }: { accountId?: string; now?: Date } = {},
): Promise<MonthPeriod> {
  const until = await dataUntil(executor, { accountId, now })
  const today = parisToday(now)
  const probe = monthPeriod(month ?? monthOf(today), until, today)
  return month === undefined
    ? monthPeriod(probe.defaultMonth, until, today)
    : probe
}

/** What the month navigators need to know about the data. */
export interface CoverageSummary {
  /** Latest day with imported data overall (see `dataUntil`), or null. */
  dataUntil: string | null
  /** Current month in Europe/Paris (`YYYY-MM`). */
  currentMonth: string
  /** Month a page shows when none is asked for (see `defaultMonth`). */
  defaultMonth: string
  /**
   * Months (`YYYY-MM`, oldest first) with at least one transaction, imported
   * or entered by hand, up to the current month.
   */
  months: string[]
}

/**
 * The data's reach for the month navigators: how far it goes, the month a
 * page opens on, and the months that have transactions at all.
 */
export async function coverageSummary(
  executor: Executor,
  now: Date = new Date(),
): Promise<CoverageSummary> {
  const today = parisToday(now)
  const current = monthOf(today)
  const t = transactionsTable
  const bookingMonth = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
  const [until, rows] = await Promise.all([
    dataUntil(executor, { now }),
    executor
      .selectDistinct({ month: bookingMonth })
      .from(t)
      .orderBy(bookingMonth),
  ])
  return {
    dataUntil: until,
    currentMonth: current,
    defaultMonth: monthPeriod(current, until, today).defaultMonth,
    months: rows.map((row) => row.month).filter((month) => month <= current),
  }
}

/** The months of « L'année dans la carte », the top of Relevés. */
const STATEMENT_MONTHS = 12

/** What the top of Relevés says of every account together (#1650). */
export interface StatementYear {
  /** Day of the latest operation the bank booked, or null without any. */
  lastOperation: string | null
  /** The last twelve months, oldest first, and their operations. */
  months: { month: string; operations: number }[]
}

/**
 * How many operations each of the last twelve months has and the day of the
 * latest one, every account together. Bank rows only, up to today: an expense
 * noted by hand is not on a statement.
 */
export async function statementYear(
  executor: Executor,
  now: Date = new Date(),
): Promise<StatementYear> {
  const today = parisToday(now)
  const t = transactionsTable
  const bookingMonth = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
  const rows = await executor
    .select({
      month: bookingMonth,
      operations: count(),
      last: max(t.bookingDate),
    })
    .from(t)
    .where(and(eq(t.manual, false), lte(t.bookingDate, today)))
    .groupBy(bookingMonth)
    .orderBy(bookingMonth)
  const counted = new Map(rows.map((row) => [row.month, row.operations]))
  return {
    lastOperation: rows.at(-1)?.last ?? null,
    months: monthsUntil(monthOf(today), STATEMENT_MONTHS).map((month) => ({
      month,
      operations: counted.get(month) ?? 0,
    })),
  }
}
