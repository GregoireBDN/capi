import { BadRequestException, Injectable, Optional } from '@nestjs/common'
import {
  and,
  type Column,
  eq,
  gt,
  gte,
  inArray,
  lte,
  min,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { AccountsService, isImportedAccount } from '#/accounts'
import { dataUntilByAccount } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { transactionLinesView, transactionsTable } from '#/database/schema'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { blankInJob } from '#/database/schema/encrypted'
import {
  keptItemId,
  seriesKey,
  seriesMerchantKey,
  RecurringService,
} from '#/recurring'
import { OwedService } from '#/owed/owed.service'
import {
  ESTIMATE_MONTHS,
  FORECAST_STALE_AFTER_DAYS,
  type ForecastDto,
  type ForecastEstimateDto,
} from './dto/forecast.dto'
import {
  averageDailyCents,
  buildProjection,
  estimateDays,
  expectedOccurrences,
  forecastItemOf,
  expectedRepaymentCredits,
  type ProjectionWindow,
  projectionStart,
  spreadEstimate,
} from './project.rules'
import {
  daysBetween,
  maxDate,
  monthEnd,
  parisToday,
  shiftMonth,
  monthOf,
} from '#/common/calendar'

type Db = PostgresJsDatabase<typeof schema>

/**
 * A line that is not an expected charge (#661): that one is an occurrence
 * of its subscription, projected (or booked) with it, never day-to-day
 * spending.
 */
function notExpectedCharge(transactionId: SQL | Column) {
  return sql`not exists (select 1 from ${transactionsTable} e where e.id = ${transactionId} and e.expected_recurring_item_id is not null)`
}

/**
 * The confirmed series, projected on their own: by key for a request,
 * which matches a row by its label, and by id for a job, which reads no
 * label of a user whose texts are under their key (#749) and takes the
 * item each row's label was last kept to name (`series_rows`, #1376).
 */
interface ConfirmedSeries {
  keys: ReadonlySet<string>
  ids: ReadonlySet<string>
}

function confirmedSeries(
  items: readonly {
    id: string
    accountId: string
    merchantKey: string
    direction: 'debit' | 'credit'
  }[],
): ConfirmedSeries {
  return {
    keys: new Set(
      items.map((item) =>
        seriesKey(item.accountId, item.merchantKey, item.direction),
      ),
    ),
    ids: new Set(items.map((item) => item.id)),
  }
}

/** A line of the day-to-day spending, before its series is told. */
interface SpendingRow {
  accountId: string
  amountCents: number
  rawLabel: string
  keptItemId: string | null
}

/** Whether `row` is a charge of a confirmed series. */
function inSeries(
  row: SpendingRow,
  series: ConfirmedSeries,
  job: boolean,
): boolean {
  if (job) return row.keptItemId !== null && series.ids.has(row.keptItemId)
  const merchantKey = seriesMerchantKey(row.rawLabel, row.amountCents)
  const direction = row.amountCents < 0 ? 'debit' : 'credit'
  return (
    merchantKey !== null &&
    series.keys.has(seriesKey(row.accountId, merchantKey, direction))
  )
}

/** What `rows` spent outside the confirmed series, refunds netted. */
function dayToDayCents(
  rows: readonly SpendingRow[],
  series: ConfirmedSeries,
): number {
  const job = isJobWithoutText()
  let spentCents = 0
  for (const row of rows) {
    if (!inSeries(row, series, job)) spentCents -= row.amountCents
  }
  return spentCents
}

export interface ForecastOptions {
  accountIds?: readonly string[]
  thresholdCents?: number
  includeVariable?: boolean
}

/**
 * End-of-month cash-flow forecast of the checking (or chosen) accounts: the
 * current balance, the remaining occurrences of the confirmed recurring
 * items, and optionally an estimate of the day-to-day spending, projected
 * day by day until the end of the month. "Today" and the month are read in
 * Europe/Paris. Everything is recomputed from the transactions on every
 * call, so the forecast follows the imports.
 *
 * Statements are imported by hand, so the data often stops before today
 * (#215): the projection starts the day after the imported data ends
 * (`coverage/` `dataUntil` of the selected accounts), not today, and the
 * days not imported yet are estimated on their own dates. Transactions
 * entered by hand since then are already in the balance: the day-to-day
 * ones replace the estimate of the elapsed days. Data more than
 * `FORECAST_STALE_AFTER_DAYS` old makes the forecast indicative: no
 * low-balance alert.
 *
 * Never logs labels or amounts.
 */
@Injectable()
export class ForecastService {
  constructor(
    private readonly database: DatabaseService,
    private readonly accountsService: AccountsService,
    private readonly recurringService: RecurringService,
    @Optional() private readonly owedService?: OwedService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  async forecast(
    {
      accountIds,
      thresholdCents = 0,
      includeVariable = true,
    }: ForecastOptions = {},
    now: Date = new Date(),
  ): Promise<ForecastDto> {
    const today = parisToday(now)
    const month = monthOf(today)

    const accounts = await this.selectAccounts(accountIds)
    const selected = new Set(accounts.map((account) => account.id))
    const coverage = await dataUntilByAccount(this.db, now)
    const knownUntil = accounts.reduce<string | null>((latest, account) => {
      const until = coverage.get(account.id)
      if (until === undefined) return latest
      return latest === null ? until : maxDate(latest, until)
    }, null)
    const window: ProjectionWindow = {
      today,
      start: projectionStart(today, knownUntil),
      monthEnd: monthEnd(month),
    }
    const stale =
      knownUntil === null ||
      daysBetween(knownUntil, today) > FORECAST_STALE_AFTER_DAYS
    // How far each account's data goes, to tell a booked or missed
    // occurrence from one not imported yet.
    const horizons = new Map(
      accounts.map((account) => [
        account.id,
        coverage.get(account.id) ?? account.balanceDate,
      ]),
    )
    const startingBalanceCents = accounts.reduce(
      (sum, account) => sum + (account.balanceCents ?? 0),
      0,
    )
    const startingBalanceDate = accounts.reduce<string | null>(
      (latest, account) =>
        account.balanceDate === null
          ? latest
          : latest === null
            ? account.balanceDate
            : maxDate(latest, account.balanceDate),
      null,
    )

    const confirmed = (
      await this.recurringService.list('confirmed', today)
    ).filter((item) => selected.has(item.accountId))
    // A cancelled item still projects its occurrences expected before its
    // end date (`expectedOccurrences`); one ended as of today is not counted.
    const active = confirmed.filter((item) => item.active)
    const items = active
      .flatMap((item) =>
        expectedOccurrences(
          forecastItemOf(item),
          window,
          horizons.get(item.accountId) ?? null,
        ),
      )
      // A contact's share of a shared recurring item comes back (#359).
      .concat(
        expectedRepaymentCredits(
          (await this.owedService?.expected(month, today)) ?? [],
          window,
          selected,
        ),
      )
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          a.expectedDate.localeCompare(b.expectedDate) ||
          a.amountCents - b.amountCents ||
          a.name.localeCompare(b.name, 'fr'),
      )

    const series = confirmedSeries(confirmed)
    const daily = includeVariable
      ? await this.averageDailySpending([...selected], series, month)
      : null
    const daysByDate = estimateDays(window, knownUntil)
    const spread = daily
      ? spreadEstimate(
          daysByDate,
          daily.dailyCents,
          await this.manualSpending([...selected], series, knownUntil, today),
          today,
        )
      : { byDate: new Map<string, number>(), coveredCents: 0 }
    const projection = buildProjection({
      window,
      startingBalanceCents,
      items,
      estimateByDate: spread.byDate,
      thresholdCents,
    })
    const estimate: ForecastEstimateDto | null = daily && {
      ...daily,
      days: [...daysByDate.values()].reduce((sum, days) => sum + days, 0),
      coveredCents: spread.coveredCents,
      totalCents: projection.estimateTotalCents,
    }

    return {
      today,
      monthEnd: window.monthEnd,
      accounts: accounts.map(
        ({ id, name, type, balanceCents, balanceDate }) => ({
          id,
          name,
          type,
          balanceCents,
          balanceDate,
        }),
      ),
      startingBalanceCents,
      startingBalanceDate,
      knownUntil,
      projectedFrom: window.start,
      stale,
      staleAfterDays: FORECAST_STALE_AFTER_DAYS,
      thresholdCents,
      recurringItemCount: active.filter((item) => !item.ended).length,
      items,
      expectedDebitsCents: items
        .filter((item) => item.amountCents < 0)
        .reduce((sum, item) => sum + item.amountCents, 0),
      expectedCreditsCents: items
        .filter((item) => item.amountCents > 0)
        .reduce((sum, item) => sum + item.amountCents, 0),
      estimate,
      points: projection.points,
      endBalanceCents: projection.endBalanceCents,
      lowest: projection.lowest,
      // Data lagging behind today would raise a false alarm (#215).
      belowThreshold: stale ? null : projection.belowThreshold,
    }
  }

  /**
   * The requested checking / savings accounts (400 for an unknown,
   * investment or meal-voucher account: the forecast is the bank's), or
   * every non-archived checking account.
   */
  private async selectAccounts(accountIds: readonly string[] | undefined) {
    const accounts = await this.accountsService.list({ includeArchived: true })
    if (accountIds === undefined || accountIds.length === 0) {
      return accounts.filter(
        (account) =>
          account.type === 'checking' &&
          !account.balanceOnly &&
          account.archivedAt === null,
      )
    }
    const wanted = new Set(accountIds)
    const found = accounts.filter((account) => wanted.has(account.id))
    if (
      found.length !== wanted.size ||
      found.some((account) => !isImportedAccount(account))
    ) {
      throw new BadRequestException(
        'accountIds must be checking or savings accounts fed by imports',
      )
    }
    return found
  }

  /**
   * Average daily day-to-day spending over the last `ESTIMATE_MONTHS` full
   * months (from the accounts' first transaction when they are younger):
   * `expense` transactions that are not one-offs and not part of a confirmed
   * recurring item (those are projected on their own), refunds netted.
   * Transfers are never expenses. Null without any history in the period.
   */
  private async averageDailySpending(
    accountIds: string[],
    series: ConfirmedSeries,
    month: string,
  ): Promise<Omit<
    ForecastEstimateDto,
    'days' | 'coveredCents' | 'totalCents'
  > | null> {
    if (accountIds.length === 0) return null
    const t = transactionsTable
    const periodEnd = monthEnd(shiftMonth(month, -1))
    const [{ first }] = await this.db
      .select({ first: min(t.bookingDate) })
      .from(t)
      .where(inArray(t.accountId, accountIds))
    if (first === null || first > periodEnd) return null
    const from = maxDate(`${shiftMonth(month, -ESTIMATE_MONTHS)}-01`, first)

    // Lines: a refund part of a split incoming transaction (#357) nets the
    // spending like a refund filed as an expense.
    const lines = transactionLinesView
    const rows = await this.db
      .select({
        // Filtered on the selected accounts: never null.
        accountId: sql<string>`${lines.accountId}`.as('account_id'),
        amountCents: lines.amountCents,
        rawLabel: blankInJob(lines.rawLabel),
        keptItemId: keptItemId('transaction_lines'),
      })
      .from(lines)
      .where(
        and(
          inArray(lines.accountId, accountIds),
          eq(lines.kind, 'expense'),
          eq(lines.isOneOff, false),
          notExpectedCharge(lines.id),
          gte(lines.bookingDate, from),
          lte(lines.bookingDate, periodEnd),
        ),
      )
    const spentCents = dayToDayCents(rows, series)
    const dailyCents = averageDailyCents(spentCents, from, periodEnd)
    if (dailyCents === null) return null
    return { dailyCents, basedOnFrom: from, basedOnTo: periodEnd }
  }

  /**
   * Day-to-day spending entered by hand (`manual`) after `knownUntil` and up
   * to today, in positive cents: the same `expense` transactions as the
   * estimate (no one-offs, no confirmed recurring series), refunds netted.
   * They are already in the balance. Without imported data, today's only.
   */
  private async manualSpending(
    accountIds: string[],
    series: ConfirmedSeries,
    knownUntil: string | null,
    today: string,
  ): Promise<number> {
    if (accountIds.length === 0) return 0
    // Lines, like the estimate: a split's refund part nets the spending.
    const t = transactionLinesView
    const rows = await this.db
      .select({
        // Filtered on the owner's accounts: never null.
        accountId: sql<string>`${t.accountId}`.as('account_id'),
        amountCents: t.amountCents,
        rawLabel: blankInJob(t.rawLabel),
        keptItemId: keptItemId('transaction_lines'),
      })
      .from(t)
      .where(
        and(
          inArray(t.accountId, accountIds),
          eq(t.manual, true),
          eq(t.kind, 'expense'),
          eq(t.isOneOff, false),
          notExpectedCharge(t.id),
          knownUntil === null
            ? gte(t.bookingDate, today)
            : gt(t.bookingDate, knownUntil),
          lte(t.bookingDate, today),
        ),
      )
    const spentCents = dayToDayCents(rows, series)
    return Math.max(0, spentCents)
  }
}
