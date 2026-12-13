import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, gte, lt, sql } from 'drizzle-orm'
import { resolvePeriod } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import { categoriesTable, transactionsTable } from '#/database/schema'
import {
  type BudgetRow,
  budgetStatus,
  paceCents,
  roundToEuro,
  targetsInEffect,
} from './budget-math'
import {
  type BudgetDto,
  type BudgetEnvelopePaidDto,
  type BudgetHistoryDto,
  type BudgetIncomeDto,
  type BudgetIncomeLineDto,
  type IncomeSuggestionDto,
  type IncomeSuggestionsDto,
  type BudgetMonthDto,
  type BudgetSuggestionsDto,
  type EnvelopeDto,
  type EnvelopesDto,
  type UpsertBudgetDto,
} from './dto/budget.dto'
import { monthlyEquivalentCents } from '#/recurring/detect'
import type { MonthPeriod } from '#/coverage/period'
import {
  creditRunsIn,
  expectedByNow,
  type IncomeCredit,
  incomeLineStatus,
} from './income'
import { envelopePaid, type EnvelopePaidRow } from '#/envelopes/paid'
import {
  monthEnd,
  monthStart,
  monthsUntil,
  parisToday,
  shiftMonth,
} from '#/common/calendar'
import { buildHistory } from './budget-history'
import { budgetLines, lineTotals, unbudgeted } from './budget-month'
import * as q from './budget-queries'
import { endTarget, writeTarget } from './budget-writes'
import {
  type CategoryInfo,
  type Db,
  type Executor,
  type IncomeRow,
  ofKind,
  sum,
  toMonth,
} from './budget-queries'

/** What envelopes paid per category, largest first (ADR 0008 §5). */
function envelopePaidByCategory(
  rows: EnvelopePaidRow[],
): Map<string | null, BudgetEnvelopePaidDto[]> {
  const byCategory = new Map<string | null, BudgetEnvelopePaidDto[]>()
  for (const row of rows) {
    const list = byCategory.get(row.categoryId) ?? []
    const existing = list.find((p) => p.envelopeId === row.envelopeId)
    if (existing) existing.paidCents += row.paidCents
    else
      list.push({
        envelopeId: row.envelopeId,
        name: row.envelopeName,
        icon: row.envelopeIcon,
        color: row.envelopeColor,
        paidCents: row.paidCents,
      })
    byCategory.set(row.categoryId, list)
  }
  for (const list of byCategory.values()) {
    list.sort((a, b) => b.paidCents - a.paidCents)
  }
  return byCategory
}

/**
 * Monthly budgets: effective-dated targets per expense category, compared
 * with the month's spending, and the planned income per income category
 * (#315), compared with what came in.
 *
 * Spending of a category in a month = − Σ `amountCents` of its `expense`
 * transactions booked that month, so refunds filed in the category reduce
 * it. Transfers between the user's own accounts are never counted (they are
 * `transfer`, not `expense`), and income filed in an expense category is not
 * either. The same figure is what the transactions page totals for
 * `month` + `category` + `kind=expense`.
 *
 * Every month argument is a `YYYY-MM` calendar month; the controller fills
 * in the current Europe/Paris month by default.
 */
@Injectable()
export class BudgetsService {
  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  /**
   * Whether `month` has a budget line in effect, its own or carried over
   * from an earlier month (the month review offers to prepare it otherwise).
   */
  async hasBudget(
    month: string,
    executor: Executor = this.db,
  ): Promise<boolean> {
    const rows = await q.budgetRows(executor, month)
    return targetsInEffect(rows, month).size > 0
  }

  /**
   * Targets vs spending for one month, plus the unbudgeted spending. Without
   * `month`, the current month when it has data, else the month the data
   * stops in; `period` says how far the month's data goes.
   */
  async month(
    requested?: string,
    executor: Executor = this.db,
    now: Date = new Date(),
  ): Promise<BudgetMonthDto> {
    const period = await resolvePeriod(executor, requested, { now })
    const { month } = period
    const [rows, spent, categories, incomeRows, credits, prepaidBy, paid] =
      await Promise.all([
        q.budgetRows(executor, month),
        q.spending(executor, month, month),
        q.categories(executor),
        q.income(executor, month, month),
        q.incomeCredits(executor),
        q.prepaid(executor, month),
        envelopePaid(
          executor,
          monthStart(month),
          monthStart(shiftMonth(month, 1)),
        ),
      ])
    const inEffect = targetsInEffect(rows, month)
    const read = {
      targets: ofKind(inEffect, categories, 'expense'),
      categories,
      spending: spent,
      prepaid: prepaidBy,
      paidBy: envelopePaidByCategory(paid),
    }
    const items = budgetLines(read)
    const totals = lineTotals(items)
    const incomeSide = incomeLines(
      period,
      ofKind(inEffect, categories, 'income'),
      categories,
      incomeRows,
      credits,
    )
    const plannedIncomeCents = incomeSide.totals.plannedCents

    return {
      month,
      period,
      items,
      income: incomeSide,
      plan: {
        plannedIncomeCents,
        budgetedExpensesCents: totals.targetCents,
        toSaveCents:
          incomeSide.items.length > 0
            ? plannedIncomeCents - totals.targetCents
            : null,
      },
      totals,
      unbudgeted: unbudgeted(read),
    }
  }

  /**
   * The envelopes of `month` (default: the current month in Europe/Paris):
   * the budget lines followed during the month (`tracked`), with what was
   * spent, imported and noted by hand alike, and where an even pace would be
   * today. A past month is over: its pace is the whole target
   * (`dayOfMonth` = `daysInMonth`) and nothing is ahead of it; a future month
   * has not started (`dayOfMonth` 0). Not tied to the data coverage: the
   * point is to follow the month before its statement is imported.
   */
  async envelopes(
    requested?: string,
    executor: Executor = this.db,
    now: Date = new Date(),
    { all = false }: { all?: boolean } = {},
  ): Promise<EnvelopesDto> {
    const today = parisToday(now)
    const current = today.slice(0, 7)
    const month = requested ?? current
    const daysInMonth = Number(monthEnd(month).slice(8, 10))
    const dayOfMonth =
      month === current
        ? Number(today.slice(8, 10))
        : month < current
          ? daysInMonth
          : 0
    const [rows, spentRows, categories, paid] = await Promise.all([
      q.budgetRows(executor, month),
      q.envelopeSpending(executor, month),
      q.categories(executor),
      envelopePaid(
        executor,
        monthStart(month),
        monthStart(shiftMonth(month, 1)),
      ),
    ])
    const spentBy = new Map(spentRows.map((row) => [row.categoryId, row]))
    const paidBy = envelopePaidByCategory(paid)

    const items: EnvelopeDto[] = []
    for (const [categoryId, target] of targetsInEffect(rows, month)) {
      const category = categories.get(categoryId)
      if ((!all && !target.tracked) || category?.kind !== 'expense') continue
      const spentCents = spentBy.get(categoryId)?.spentCents ?? 0
      const envelopePaidCents = sum(
        (paidBy.get(categoryId) ?? []).map((p) => p.paidCents),
      )
      const ownSpentCents = spentCents - envelopePaidCents
      const pace = paceCents(target.monthlyTargetCents, dayOfMonth, daysInMonth)
      items.push({
        categoryId,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        targetCents: target.monthlyTargetCents,
        tracked: target.tracked ?? false,
        spentCents,
        manualCents: spentBy.get(categoryId)?.manualCents ?? 0,
        envelopePaidCents,
        remainingCents: target.monthlyTargetCents - ownSpentCents,
        paceCents: pace,
        // Only a month under way can be ahead of its pace.
        aheadOfPace: month === current && ownSpentCents > pace,
        status: budgetStatus(ownSpentCents, target.monthlyTargetCents),
      })
    }
    items.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return {
      month,
      current: month === current,
      today,
      dayOfMonth,
      daysInMonth,
      items,
    }
  }

  /**
   * Target and spending per month for the `count` months ending with
   * `last`, for every category budgeted in at least one of them.
   */
  async history(
    last: string,
    count: number,
    executor: Executor = this.db,
  ): Promise<BudgetHistoryDto> {
    const months = monthsUntil(last, count)
    const [rows, spent, categories, incomeRows] = await Promise.all([
      q.budgetRows(executor, last),
      q.spending(executor, months[0], last),
      q.categories(executor),
      q.income(executor, months[0], last),
    ])
    return buildHistory(months, {
      rows,
      spending: spent,
      categories,
      income: incomeRows,
    })
  }

  /**
   * Suggested targets for `month`: the average monthly spending of each
   * expense category over the `count` full months before it, one-offs
   * excluded (they are left out of monthly averages), rounded to the euro.
   * The average divides by the months that have transactions at all, so a
   * history shorter than the window is not diluted by empty months.
   * Nothing is saved.
   */
  async suggest(
    month: string,
    count: number,
    executor: Executor = this.db,
  ): Promise<BudgetSuggestionsDto> {
    const months = monthsUntil(shiftMonth(month, -1), count)
    const start = monthStart(months[0])
    const next = monthStart(month)
    const [rows, spending, categories, withData] = await Promise.all([
      q.budgetRows(executor, month),
      q.spending(executor, months[0], months.at(-1)!),
      q.categories(executor),
      executor
        .selectDistinct({
          month: sql<string>`to_char(${transactionsTable.bookingDate}, 'YYYY-MM')`,
        })
        .from(transactionsTable)
        .where(
          and(
            gte(transactionsTable.bookingDate, start),
            lt(transactionsTable.bookingDate, next),
          ),
        ),
    ])
    const monthsWithData = withData.length
    const targets = targetsInEffect(rows, month)

    const totals = new Map<string, number>()
    for (const row of spending) {
      if (row.categoryId === null) continue
      const category = categories.get(row.categoryId)
      if (category?.kind !== 'expense') continue
      if (category.archivedAt && !targets.get(row.categoryId)) continue
      totals.set(
        row.categoryId,
        (totals.get(row.categoryId) ?? 0) + row.spentExcludingOneOffsCents,
      )
    }

    const items =
      monthsWithData === 0
        ? []
        : [...totals]
            .map(([categoryId, total]) => {
              const category = categories.get(categoryId)!
              const averageCents = Math.round(total / monthsWithData)
              return {
                categoryId,
                slug: category.slug,
                name: category.name,
                color: category.color,
                icon: category.icon,
                averageCents,
                suggestedCents: roundToEuro(averageCents),
                currentTargetCents:
                  targets.get(categoryId)?.monthlyTargetCents ?? null,
              }
            })
            .filter((item) => item.suggestedCents > 0)
            .sort(
              (a, b) =>
                b.suggestedCents - a.suggestedCents ||
                a.name.localeCompare(b.name, 'fr'),
            )

    return { month, months, monthsWithData, items }
  }

  /**
   * Sets the target of a category from `effectiveFrom` on (upsert of that
   * month's row). Later rows are kept: a target already planned for a later
   * month still takes over from it. An omitted note is carried over from the
   * target in effect, and so is an omitted `tracked` flag.
   */
  upsert(
    categoryId: string,
    effectiveFrom: string,
    dto: Pick<UpsertBudgetDto, 'monthlyTargetCents' | 'note' | 'tracked'>,
  ): Promise<BudgetDto> {
    return this.db.transaction(async (tx) => {
      const kind = await this.requireBudgetableCategory(tx, categoryId)
      if (kind === 'income' && dto.tracked === true) {
        throw new BadRequestException(
          'Planned income is not followed during the month',
        )
      }
      return writeTarget(tx, { categoryId, effectiveFrom, kind, dto })
    })
  }

  /**
   * Stops budgeting a category from `from` on. Targets planned for `from` or
   * later are deleted; if a target was still in effect, a row with a null
   * target is stored at `from` to end it, so earlier months keep their
   * target in the history. Idempotent; 404 when the category never had a
   * budget.
   */
  remove(categoryId: string, from: string): Promise<void> {
    return this.db.transaction(async (tx) => {
      await endTarget(tx, categoryId, from)
    })
  }

  /**
   * Expense categories take a spending target, income categories a planned
   * income; transfers between the owner's accounts are neither (400).
   */
  private async requireBudgetableCategory(
    executor: Executor,
    id: string,
  ): Promise<'expense' | 'income'> {
    const [category] = await executor
      .select({ kind: categoriesTable.kind })
      .from(categoriesTable)
      .where(eq(categoriesTable.id, id))
      .limit(1)
    if (!category) throw new NotFoundException('Category not found')
    if (category.kind === 'transfer') {
      throw new BadRequestException(
        'Only expense and income categories can have a budget',
      )
    }
    return category.kind
  }

  /**
   * The income side of next month's plan: the plan in effect for `month`
   * (carried over from the month before) for the income categories that have
   * one, else their confirmed recurring credits at their typical amount
   * (monthly equivalent, rounded to the euro). Nothing is saved.
   */
  async suggestIncome(
    month: string,
    executor: Executor = this.db,
  ): Promise<IncomeSuggestionsDto> {
    const [rows, categories, credits] = await Promise.all([
      q.budgetRows(executor, month),
      q.categories(executor),
      q.incomeCredits(executor),
    ])
    const planned = ofKind(targetsInEffect(rows, month), categories, 'income')
    const byCategory = new Map<string, IncomeSuggestionDto>()
    const entry = (category: CategoryInfo): IncomeSuggestionDto => {
      const existing = byCategory.get(category.id)
      if (existing) return existing
      const created: IncomeSuggestionDto = {
        categoryId: category.id,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        suggestedCents: 0,
        currentPlannedCents:
          planned.get(category.id)?.monthlyTargetCents ?? null,
        sources: [],
      }
      byCategory.set(category.id, created)
      return created
    }
    for (const line of planned.values()) {
      const category = categories.get(line.categoryId)!
      entry(category).suggestedCents = line.monthlyTargetCents
    }
    for (const credit of credits) {
      const category = categories.get(credit.categoryId)
      if (category?.kind !== 'income' || planned.has(category.id)) continue
      if (category.archivedAt || !creditRunsIn(credit, month)) continue
      const item = entry(category)
      item.suggestedCents += monthlyEquivalentCents(
        credit.typicalAmountCents,
        credit.cadence,
      )
      item.sources.push(credit.name)
    }
    const items = [...byCategory.values()]
      .map((item) =>
        item.currentPlannedCents === null
          ? { ...item, suggestedCents: roundToEuro(item.suggestedCents) }
          : item,
      )
      .filter((item) => item.suggestedCents > 0)
      .sort(
        (a, b) =>
          b.suggestedCents - a.suggestedCents ||
          a.name.localeCompare(b.name, 'fr'),
      )
    return { month, items }
  }
}

/**
 * The income side of a month: each planned line with what came in (null for
 * a month without data), its like-for-like reading in a partial month, and
 * the income received outside the plan.
 */
function incomeLines(
  period: MonthPeriod,
  planned: Map<string, BudgetRow & { monthlyTargetCents: number }>,
  categories: Map<string, CategoryInfo>,
  income: readonly IncomeRow[],
  credits: readonly IncomeCredit[],
): BudgetIncomeDto {
  const known = period.status !== 'empty'
  const receivedBy = new Map(
    income.map((row) => [row.categoryId, row.receivedCents]),
  )
  const items: BudgetIncomeLineDto[] = [...planned.values()]
    .map((line) => {
      const category = categories.get(line.categoryId)!
      const plannedCents = line.monthlyTargetCents
      const receivedCents = known ? (receivedBy.get(category.id) ?? 0) : null
      const expected =
        period.status === 'complete'
          ? { expectedByNowCents: null, expectedOn: null }
          : expectedByNow(
              credits.filter((c) => c.categoryId === category.id),
              period.month,
              plannedCents,
              period.status === 'partial' ? period.dataUntil : null,
            )
      const expectedByNowCents =
        period.status === 'partial' ? expected.expectedByNowCents : null
      return {
        categoryId: category.id,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        plannedCents,
        effectiveFrom: toMonth(line.effectiveFrom),
        note: line.note,
        receivedCents,
        expectedByNowCents,
        expectedOn: expected.expectedOn,
        status: incomeLineStatus(
          period.status,
          plannedCents,
          receivedCents,
          expectedByNowCents,
        ),
      }
    })
    .sort(
      (a, b) =>
        b.plannedCents - a.plannedCents || a.name.localeCompare(b.name, 'fr'),
    )
  const unplanned = income
    .filter((row) => row.categoryId === null || !planned.has(row.categoryId))
    .map((row) => row.receivedCents)
  return {
    items,
    totals: {
      plannedCents: sum(items.map((item) => item.plannedCents)),
      receivedCents: known
        ? sum(items.map((item) => item.receivedCents ?? 0))
        : null,
      unplannedCents: known ? sum(unplanned) : null,
      lineCount: items.length,
    },
  }
}
