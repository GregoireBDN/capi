import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common'
import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { AccountsService, isImportedAccount } from '#/accounts'
import { BudgetsService } from '#/budgets'
import type { BudgetMonthDto } from '#/budgets'
import { dataUntilByAccount } from '#/coverage'
import { DashboardService } from '#/dashboard'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { RecurringService } from '#/recurring'
import { EnvelopesService } from '#/envelopes'
import { SavingsService } from '#/savings'
import {
  ACKNOWLEDGEABLE_STEPS,
  type CloseImportAccountDto,
  type CloseMonthDto,
  type MonthCloseDto,
  type MonthCloseListDto,
  type MonthCloseStepDto,
  type MonthReportDto,
  type ReportCategoryDto,
  type UpdateMonthCloseDto,
} from './dto/month-close.dto'
import { monthClosesTable, type SelectMonthClose } from './month-close.schema'
import { REPORT_VERSION, upgradeReport } from './report-version'
import {
  categoryTotals,
  continuityGaps,
  oneOffsOf,
  reviewCount,
  suggestedCount,
} from './month-close-queries'
import { categoryKey, reportChanges } from './report-changes'
import {
  daysBetween,
  monthEnd,
  parisMonth,
  shiftMonth,
} from '#/common/calendar'

export { reportChanges } from './report-changes'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

interface Options {
  now?: Date
  executor?: Executor
}

const CLOSED_MESSAGE = 'Ce mois est clôturé : rouvrez-le pour le modifier.'

/** Trimmed notes; empty means none. */
function cleanNotes(notes: string | null | undefined): string | null {
  const trimmed = notes?.trim() ?? ''
  return trimmed === '' ? null : trimmed
}

/**
 * The guided month-end review (#75). Each step is computed from what the app
 * already knows (the month review of the dashboard and its accounts not
 * updated, the coverage helper, the review queue, recurring items, budget,
 * savings target and goals); only the steps that are a matter of judgement
 * (price changes, budget, savings) are ticked by hand. Closing freezes the
 * month's report so later edits show as differences; reopening drops it.
 */
@Injectable()
export class MonthCloseService {
  constructor(
    private readonly database: DatabaseService,
    private readonly accounts: AccountsService,
    private readonly dashboard: DashboardService,
    private readonly budgets: BudgetsService,
    private readonly recurring: RecurringService,
    private readonly savings: SavingsService,
    private readonly envelopes: EnvelopesService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  async get(
    month: string,
    { now = new Date(), executor = this.db }: Options = {},
  ): Promise<MonthCloseDto> {
    const start = `${month}-01`
    const end = monthEnd(month)
    const [
      row,
      review,
      accounts,
      coverage,
      queue,
      suggested,
      confirmed,
      target,
      envelopes,
    ] = await Promise.all([
      this.find(month, executor),
      this.dashboard.review(month, { now, executor }),
      this.accounts.list({}, executor),
      dataUntilByAccount(executor, now),
      reviewCount(start, end, executor),
      suggestedCount(executor),
      this.recurring.list('confirmed'),
      this.savings.readTarget(executor),
      this.envelopes.list({}, { now, executor }),
    ])

    // Imported accounts only: a meal-voucher card is entered by hand (#298).
    const cash = accounts.filter(isImportedAccount)
    const missingIds = new Set(review.missing.map((account) => account.id))
    const daysInMonth = Number(end.slice(8))
    const importAccounts: CloseImportAccountDto[] = cash.map((account) => {
      const lastDate = coverage.get(account.id) ?? null
      const upToDate = !missingIds.has(account.id)
      return {
        id: account.id,
        name: account.name,
        type: account.type,
        lastDate,
        upToDate,
        missingDays: upToDate
          ? 0
          : lastDate === null
            ? daysInMonth
            : Math.min(daysInMonth, daysBetween(lastDate, end)),
      }
    })
    const gaps = await continuityGaps(
      cash.map((account) => ({ id: account.id, name: account.name })),
      month,
      executor,
    )

    // A price change from the cancellation date on is a charge after the
    // end, listed below instead.
    const priceChanges = confirmed.flatMap((item) =>
      item.priceChangedOn !== null &&
      item.priceChangeCents !== null &&
      item.priceChangedOn >= start &&
      item.priceChangedOn <= end &&
      (item.endedOn === null || item.priceChangedOn < item.endedOn)
        ? [
            {
              id: item.id,
              name: item.name,
              previousAmountCents: item.previousAmountCents,
              latestAmountCents: item.latestAmountCents,
              priceChangeCents: item.priceChangeCents,
              priceChangedOn: item.priceChangedOn,
            },
          ]
        : [],
    )

    const chargedAfterEnd = confirmed.flatMap((item) => {
      const { endedOn } = item
      if (endedOn === null) return []
      // Occurrences are newest first.
      const charge = item.occurrences.find(
        (o) => o.date >= endedOn && o.date >= start && o.date <= end,
      )
      return charge
        ? [
            {
              id: item.id,
              name: item.name,
              endedOn,
              chargedOn: charge.date,
              amountCents: charge.amountCents,
              cancellationProofId: item.cancellationProofId,
            },
          ]
        : []
    })

    const notes = row?.notes ?? null
    const budget = await this.budgets.month(month, executor, now)
    const report = await this.report(month, {
      now,
      executor,
      notes,
      flow: review.flow,
      netWorthCents: review.netWorth.endCents,
      savingsTargetCents: target,
      budget,
    })

    const acknowledged = ACKNOWLEDGEABLE_STEPS.filter((step) =>
      row?.acknowledged.includes(step),
    )
    const ack = new Set<string>(acknowledged)
    // Values typed by hand: investments and « Solde seul » balances (#775).
    const investments = review.missing.filter(
      (account) => account.group === 'investments' || account.balanceOnly,
    )
    const closed = row?.closedAt != null && row.report !== null
    const done: Record<MonthCloseStepDto['key'], boolean> = {
      imports: importAccounts.every((a) => a.upToDate) && gaps.length === 0,
      review_queue: queue === 0,
      recurring:
        suggested === 0 &&
        ((priceChanges.length === 0 && chargedAfterEnd.length === 0) ||
          ack.has('recurring')),
      // Shown as the month's answer, nothing to tick (#541); old ticks are
      // kept and ignored.
      budget: true,
      savings: true,
      investments: investments.length === 0,
      close: closed,
    }

    const closedReport = closed
      ? upgradeReport(row.reportVersion!, row.report, {
          icons: new Map(report.categories.map((c) => [c.categoryId, c.icon])),
        })
      : null
    return {
      month,
      nextMonth: shiftMonth(month, 1),
      period: review.period,
      closable: month < parisMonth(now),
      status: closed ? 'closed' : 'open',
      closedAt: closed ? row.closedAt!.toISOString() : null,
      notes,
      acknowledged,
      steps: (Object.keys(done) as MonthCloseStepDto['key'][]).map((key) => ({
        key,
        done: done[key],
      })),
      imports: { accounts: importAccounts, gaps },
      reviewQueue: { count: queue },
      recurring: { suggestedCount: suggested, priceChanges, chargedAfterEnd },
      budget: review.budget,
      income: {
        plannedCents: budget.income.totals.plannedCents,
        receivedCents: budget.income.totals.receivedCents,
        shortfalls: budget.income.items
          .filter(
            (item) => item.status === 'missing' || item.status === 'short',
          )
          .map((item) => ({
            categoryId: item.categoryId,
            name: item.name,
            color: item.color,
            icon: item.icon,
            plannedCents: item.plannedCents,
            receivedCents: item.receivedCents,
            status: item.status,
          })),
      },
      savings: {
        netCents: review.flow.netCents,
        targetCents: target,
        gapCents: target === null ? null : review.flow.netCents - target,
        envelopes: envelopes.map((envelope) => ({
          id: envelope.id,
          name: envelope.name,
          icon: envelope.icon,
          color: envelope.color,
          targetCents: envelope.targetCents,
          totalCents: envelope.totalCents,
          progressRatio: envelope.plan.progressRatio,
          reached: envelope.plan.reached,
          dueDate: envelope.dueDate,
        })),
      },
      investments: { accounts: investments },
      report,
      closedReport,
      changes: closedReport ? reportChanges(closedReport, report) : [],
    }
  }

  /** Notes and steps ticked by hand; refused while the month is closed. */
  async update(
    month: string,
    dto: UpdateMonthCloseDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<MonthCloseDto> {
    const set: Partial<{ notes: string | null; acknowledged: string[] }> = {}
    if (dto.notes !== undefined) set.notes = cleanNotes(dto.notes)
    if (dto.acknowledged !== undefined) set.acknowledged = dto.acknowledged
    const saved = await this.db
      .insert(monthClosesTable)
      .values({ month, ...set })
      .onConflictDoUpdate({
        target: [monthClosesTable.userId, monthClosesTable.month],
        set: { ...set, updatedAt: new Date() },
        setWhere: isNull(monthClosesTable.closedAt),
      })
      .returning({ id: monthClosesTable.id })
    if (saved.length === 0) throw new ConflictException(CLOSED_MESSAGE)
    return this.get(month, { now })
  }

  /**
   * The closed months, oldest first (#342): the MCP's `close_months` finds the
   * first month ever closed here without reading every month's review.
   */
  async listClosed(executor: Executor = this.db): Promise<MonthCloseListDto> {
    const rows = await executor
      .select({
        month: monthClosesTable.month,
        closedAt: monthClosesTable.closedAt,
      })
      .from(monthClosesTable)
      .where(isNotNull(monthClosesTable.closedAt))
      .orderBy(asc(monthClosesTable.month))
    return {
      closed: rows.map((row) => ({
        month: row.month,
        closedAt: (row.closedAt as Date).toISOString(),
      })),
    }
  }

  /** Freezes the month's report; only a month that is over can be closed. */
  async close(
    month: string,
    dto: CloseMonthDto,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<MonthCloseDto> {
    if (month >= parisMonth(now)) {
      throw new BadRequestException(
        'Le mois n’est pas terminé : il ne peut pas encore être clôturé.',
      )
    }
    const row = await this.find(month, this.db)
    if (row?.closedAt) throw new ConflictException('Ce mois est déjà clôturé.')
    const notes =
      dto.notes !== undefined ? cleanNotes(dto.notes) : (row?.notes ?? null)
    const report = await this.report(month, { now, executor: this.db, notes })
    const values = {
      notes,
      closedAt: now,
      report,
      reportVersion: REPORT_VERSION,
    }
    const saved = await this.db
      .insert(monthClosesTable)
      .values({ month, ...values })
      .onConflictDoUpdate({
        target: [monthClosesTable.userId, monthClosesTable.month],
        set: { ...values, updatedAt: new Date() },
        setWhere: isNull(monthClosesTable.closedAt),
      })
      .returning({ id: monthClosesTable.id })
    if (saved.length === 0)
      throw new ConflictException('Ce mois est déjà clôturé.')
    return this.get(month, { now })
  }

  /** Drops the frozen report; the month is reviewed again from live data. */
  async reopen(
    month: string,
    { now = new Date() }: { now?: Date } = {},
  ): Promise<MonthCloseDto> {
    const reopened = await this.db
      .update(monthClosesTable)
      .set({
        closedAt: null,
        report: null,
        reportVersion: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(monthClosesTable.month, month),
          isNotNull(monthClosesTable.closedAt),
        ),
      )
      .returning({ id: monthClosesTable.id })
    if (reopened.length === 0) {
      throw new ConflictException('Ce mois n’est pas clôturé.')
    }
    return this.get(month, { now })
  }

  // --- Helpers --------------------------------------------------------------

  private async find(
    month: string,
    executor: Executor,
  ): Promise<SelectMonthClose | null> {
    const [row] = await executor
      .select()
      .from(monthClosesTable)
      .where(eq(monthClosesTable.month, month))
    return row ?? null
  }

  /**
   * The month's report as the data stands: flow, net worth at the month end,
   * savings target, totals per category (with the month before and the
   * budget targets) and the largest one-offs.
   */
  private async report(
    month: string,
    {
      now,
      executor,
      notes,
      ...known
    }: {
      now: Date
      executor: Executor
      notes: string | null
      flow?: MonthReportDto['flow']
      netWorthCents?: number | null
      savingsTargetCents?: number | null
      budget?: BudgetMonthDto
    },
  ): Promise<MonthReportDto> {
    const [review, target, budget, totals, oneOffs] = await Promise.all([
      known.flow === undefined
        ? this.dashboard.review(month, { now, executor })
        : null,
      known.savingsTargetCents === undefined
        ? this.savings.readTarget(executor)
        : known.savingsTargetCents,
      known.budget ?? this.budgets.month(month, executor, now),
      categoryTotals(month, executor),
      oneOffsOf(month, executor),
    ])

    const categories = new Map<string, ReportCategoryDto>()
    for (const row of totals) {
      const key = categoryKey(row)
      const entry = categories.get(key) ?? {
        categoryId: row.categoryId,
        name: row.name,
        color: row.color,
        icon: row.icon,
        kind: row.kind,
        amountCents: 0,
        previousAmountCents: 0,
        targetCents: null,
      }
      const amount = row.kind === 'expense' ? -row.totalCents : row.totalCents
      if (row.month === month) entry.amountCents = amount
      else entry.previousAmountCents = amount
      categories.set(key, entry)
    }
    for (const item of budget.items) {
      const key = categoryKey({ kind: 'expense', categoryId: item.categoryId })
      const entry = categories.get(key) ?? {
        categoryId: item.categoryId,
        name: item.name,
        color: item.color,
        icon: item.icon,
        kind: 'expense' as const,
        amountCents: 0,
        previousAmountCents: 0,
        targetCents: null,
      }
      entry.targetCents = item.targetCents
      categories.set(key, entry)
    }
    for (const item of budget.income.items) {
      const key = categoryKey({ kind: 'income', categoryId: item.categoryId })
      const entry = categories.get(key) ?? {
        categoryId: item.categoryId,
        name: item.name,
        color: item.color,
        icon: item.icon,
        kind: 'income' as const,
        amountCents: 0,
        previousAmountCents: 0,
        targetCents: null,
      }
      entry.targetCents = item.plannedCents
      categories.set(key, entry)
    }

    const flow = known.flow ?? review!.flow
    return {
      month,
      flow,
      netWorthCents:
        known.netWorthCents !== undefined
          ? known.netWorthCents
          : review!.netWorth.endCents,
      savingsTargetCents: target,
      categories: [...categories.values()].sort(
        (a, b) =>
          (a.kind === b.kind ? 0 : a.kind === 'expense' ? -1 : 1) ||
          b.amountCents - a.amountCents ||
          (a.name ?? '').localeCompare(b.name ?? '', 'fr'),
      ),
      oneOffs,
      notes,
      plan: {
        plannedIncomeCents: budget.plan.plannedIncomeCents,
        receivedIncomeCents: budget.income.totals.receivedCents ?? 0,
        budgetedExpensesCents: budget.plan.budgetedExpensesCents,
        plannedSavingsCents: budget.plan.toSaveCents,
        actualSavingsCents: flow.netCents,
      },
    }
  }
}
