import { Injectable } from '@nestjs/common'
import { and, eq, gte, lte, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import {
  type AccountWithBalance,
  AccountsService,
} from '#/accounts/accounts.service'
import { dataUntil } from '#/coverage/coverage'
import { monthPeriod } from '#/coverage/period'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import { EnvelopesService } from '#/envelopes/envelopes.service'
import { parisToday } from '#/investments/days'
import { RecurringService } from '#/recurring/recurring.service'
import {
  YEAR_TOP_CATEGORIES,
  type YearCategoryDto,
  type YearFlowDto,
  type YearMonthDto,
  type YearReviewDto,
} from './dto/year-review.dto'
import { yearEnd, yearPeriod, yearStart } from './year'

type Db = PostgresJsDatabase<typeof schema>

const pad = (value: number) => String(value).padStart(2, '0')

/** Sum of the known balances, or null when none is known. */
function sumBalances(accounts: AccountWithBalance[]): number | null {
  let total: number | null = null
  for (const account of accounts) {
    if (account.balanceCents === null) continue
    total = (total ?? 0) + account.balanceCents
  }
  return total
}

function flow(incomeCents: number, expenseCents: number): YearFlowDto {
  const savedCents = incomeCents + expenseCents
  return {
    incomeCents,
    expenseCents,
    savedCents,
    savingsRate: incomeCents > 0 ? savedCents / incomeCents : null,
  }
}

/**
 * « Bilan de l'année » (#666): a year at a glance, read from
 * `transaction_lines` (a split part counts with its own kind and category,
 * an expense counts minus its shares owed to the owner, a repayment is
 * neither income nor spending) and `coverage/`. Transfers between the
 * user's own accounts are never income or expense; one-offs count, as in
 * the balance. A partial year is compared like for like with the same days
 * of the year before. Balances only give the net worth, never income or
 * expenses.
 */
@Injectable()
export class YearReviewService {
  /** Clock for "today"; replaced in tests. */
  now: () => Date = () => new Date()

  constructor(
    private readonly database: DatabaseService,
    private readonly accounts: AccountsService,
    private readonly recurring: RecurringService,
    private readonly envelopes: EnvelopesService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  async review(year?: number): Promise<YearReviewDto> {
    const now = this.now()
    const today = parisToday(now)
    const until = await dataUntil(this.db, { now })
    const probe = yearPeriod(year ?? Number(today.slice(0, 4)), until, today)
    const period =
      year === undefined ? yearPeriod(probe.defaultYear, until, today) : probe
    const current = period.year === Number(today.slice(0, 4))

    const start = yearStart(period.year)
    const end = period.until ?? start
    const previousStart = yearStart(period.previousYear)
    const previousEnd = period.previousUntil ?? previousStart
    const empty = period.until === null
    const netWorthEnd = current ? today : yearEnd(period.year)

    const [
      years,
      monthly,
      categories,
      previousCategories,
      previousFlow,
      startAccounts,
      endAccounts,
      recurring,
      envelopes,
    ] = await Promise.all([
      this.years(),
      empty ? [] : this.monthly(start, end),
      empty ? [] : this.byCategory(start, end),
      empty ? [] : this.byCategory(previousStart, previousEnd),
      empty ? null : this.flow(previousStart, previousEnd),
      this.accounts.list({ asOf: yearEnd(period.previousYear) }),
      // A future year has no balances yet: nothing to read.
      netWorthEnd <= today
        ? this.accounts.list({ asOf: netWorthEnd })
        : Promise.resolve([]),
      current ? this.recurring.summary(today) : null,
      current ? this.envelopes.list({}, { now }) : null,
    ])

    const months: YearMonthDto[] = Array.from({ length: 12 }, (_, index) => {
      const month = `${period.year}-${pad(index + 1)}`
      const p = monthPeriod(month, until, today)
      const row = monthly.find((m) => m.month === month)
      const income = row?.incomeCents ?? 0
      const expense = row?.expenseCents ?? 0
      return {
        month,
        status: p.status,
        throughDay: p.throughDay,
        incomeCents: income,
        expenseCents: expense,
        savedCents: income + expense,
      }
    })
    const totals = flow(
      months.reduce((sum, m) => sum + m.incomeCents, 0),
      months.reduce((sum, m) => sum + m.expenseCents, 0),
    )

    const previousByKey = new Map(
      previousCategories.map((row) => [row.categoryId, row.spentCents]),
    )
    const rows: YearCategoryDto[] = categories
      .filter((row) => row.spentCents > 0)
      .map((row) => {
        const previousSpentCents = previousByKey.get(row.categoryId) ?? 0
        return {
          ...row,
          previousSpentCents,
          deltaCents: row.spentCents - previousSpentCents,
        }
      })
      .sort(
        (a, b) =>
          b.spentCents - a.spentCents ||
          (a.name ?? '').localeCompare(b.name ?? '', 'fr'),
      )
    const top = rows.slice(0, YEAR_TOP_CATEGORIES)
    const spent = rows.reduce((sum, row) => sum + row.spentCents, 0)
    const topSpent = top.reduce((sum, row) => sum + row.spentCents, 0)

    // The year before is compared only when its data starts in its
    // January: a year known from October on is no year to compare with.
    const first = years.length > 0 ? await this.firstDay() : null
    const hasPrevious =
      previousFlow !== null &&
      previousFlow.count > 0 &&
      first !== null &&
      first <= `${period.previousYear}-01-31`
    const biggestIncrease = hasPrevious
      ? (rows
          .filter((row) => row.deltaCents > 0)
          .sort((a, b) => b.deltaCents - a.deltaCents)[0] ?? null)
      : null

    const withTarget = (envelopes ?? []).filter((e) => e.targetCents !== null)

    return {
      period,
      years,
      totals,
      previous: hasPrevious
        ? flow(previousFlow.incomeCents, previousFlow.expenseCents)
        : null,
      months,
      categories: top,
      otherCents: Math.max(0, spent - topSpent),
      biggestIncrease,
      netWorth: {
        startDate: yearEnd(period.previousYear),
        startCents: sumBalances(startAccounts),
        endDate: netWorthEnd,
        endCents: sumBalances(endAccounts),
      },
      recurring: recurring
        ? {
            yearlyCents: recurring.debits.yearlyCents,
            count: recurring.debits.count,
          }
        : null,
      envelopes: envelopes
        ? {
            reachedCount: withTarget.filter((e) => e.plan.reached).length,
            withTargetCount: withTarget.length,
          }
        : null,
    }
  }

  /** Years with at least one transaction, oldest first. */
  private async years(): Promise<number[]> {
    const t = transactionsTable
    const year = sql<number>`extract(year from ${t.bookingDate})::int`
    const rows = await this.db.selectDistinct({ year }).from(t).orderBy(year)
    return rows.map((row) => Number(row.year))
  }

  /** Day of the earliest transaction, or null. */
  private async firstDay(): Promise<string | null> {
    const t = transactionsTable
    const [row] = await this.db
      .select({ first: sql<string | null>`min(${t.bookingDate})` })
      .from(t)
    return row?.first ?? null
  }

  /** Income and expenses per month between two days (both included). */
  private async monthly(from: string, to: string) {
    const t = transactionLinesView
    const month = sql<string>`to_char(${t.bookingDate}, 'YYYY-MM')`
    const sumOf = (kind: 'income' | 'expense') =>
      sql<number>`coalesce(sum(${t.amountCents}) filter (where ${eq(t.kind, kind)}), 0)::bigint`.mapWith(
        Number,
      )
    return this.db
      .select({
        month,
        incomeCents: sumOf('income'),
        expenseCents: sumOf('expense'),
      })
      .from(t)
      .where(and(gte(t.bookingDate, from), lte(t.bookingDate, to)))
      .groupBy(month)
  }

  /** Income, expenses and line count between two days (both included). */
  private async flow(from: string, to: string) {
    const t = transactionLinesView
    const sumOf = (kind: 'income' | 'expense') =>
      sql<number>`coalesce(sum(${t.amountCents}) filter (where ${eq(t.kind, kind)}), 0)::bigint`.mapWith(
        Number,
      )
    const [row] = await this.db
      .select({
        incomeCents: sumOf('income'),
        expenseCents: sumOf('expense'),
        count: sql<number>`count(*)`.mapWith(Number),
      })
      .from(t)
      .where(and(gte(t.bookingDate, from), lte(t.bookingDate, to)))
    return row
  }

  /**
   * Expenses per category between two days (both included), money out
   * positive, refunds netting their category; the expenses without a
   * category under `categoryId` null.
   */
  private async byCategory(from: string, to: string) {
    const t = transactionLinesView
    const c = categoriesTable
    const rows = await this.db
      .select({
        categoryId: t.categoryId,
        slug: c.slug,
        name: c.name,
        color: c.color,
        icon: c.icon,
        spentCents:
          sql<number>`-coalesce(sum(${t.amountCents}), 0)::bigint`.mapWith(
            Number,
          ),
      })
      .from(t)
      .leftJoin(c, eq(c.id, t.categoryId))
      .where(
        and(
          eq(t.kind, 'expense'),
          gte(t.bookingDate, from),
          lte(t.bookingDate, to),
        ),
      )
      .groupBy(t.categoryId, c.slug, c.name, c.color, c.icon)
    // `|| 0` turns a `-0` into 0.
    return rows.map((row) => ({ ...row, spentCents: row.spentCents || 0 }))
  }
}
