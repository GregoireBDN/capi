import type { CategoryIcon } from '#/categories/category-icons'
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, eq, gte, inArray, lt, lte, type SQL, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { resolvePeriod } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  budgetsTable,
  categoriesTable,
  recurringItemsTable,
  transactionLinesView,
  transactionsTable,
} from '#/database/schema'
import {
  type BudgetRow,
  budgetStatus,
  paceCents,
  percentUsed,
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
  type BudgetLineDto,
  type BudgetMonthDto,
  type BudgetPrepaidDto,
  type BudgetSuggestionsDto,
  type EnvelopeDto,
  type EnvelopesDto,
  type UnbudgetedCategoryDto,
  UNBUDGETED_TOP_COUNT,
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

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
/** The database or an open transaction. */
type Executor = Db | Tx

interface CategoryInfo {
  id: string
  slug: string
  name: string
  color: string | null
  icon: CategoryIcon | null
  kind: 'expense' | 'income' | 'transfer'
  /** Archived categories get no suggestion unless they have a target. */
  archivedAt: Date | null
}

/** Spending of one category (null = uncategorized) in one month. */
interface SpendingRow {
  month: string
  categoryId: string | null
  /** Positive cents: −Σ amount of the `expense` transactions. */
  spentCents: number
  spentExcludingOneOffsCents: number
  /** Positive cents before what others owe or repaid on them (#359). */
  grossSpentCents: number
}

/** Income of one category (null = uncategorized) in one month. */
interface IncomeRow {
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

const budgetColumns = {
  id: budgetsTable.id,
  categoryId: budgetsTable.categoryId,
  effectiveFrom: budgetsTable.effectiveFrom,
  monthlyTargetCents: budgetsTable.monthlyTargetCents,
  note: budgetsTable.note,
  tracked: budgetsTable.tracked,
}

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

/** `2026-11-01` → `2026-11`. */
function toMonth(date: string): string {
  return date.slice(0, 7)
}

/** The budget rows in effect whose category is of `kind`. */
function ofKind<T extends { categoryId: string }>(
  targets: Map<string, T>,
  categories: Map<string, CategoryInfo>,
  kind: 'expense' | 'income',
): Map<string, T> {
  return new Map(
    [...targets].filter(([id]) => categories.get(id)?.kind === kind),
  )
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
    const rows = await this.budgetRows(executor, month)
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
    const [rows, spending, categories, income, credits, prepaid, paid] =
      await Promise.all([
        this.budgetRows(executor, month),
        this.spending(executor, month, month),
        this.categories(executor),
        this.income(executor, month, month),
        this.incomeCredits(executor),
        this.prepaid(executor, month),
        envelopePaid(
          executor,
          monthStart(month),
          monthStart(shiftMonth(month, 1)),
        ),
      ])
    const paidBy = envelopePaidByCategory(paid)
    const inEffect = targetsInEffect(rows, month)
    const targets = ofKind(inEffect, categories, 'expense')
    const spentBy = new Map(spending.map((row) => [row.categoryId, row]))

    const items: BudgetLineDto[] = []
    for (const [categoryId, target] of targets) {
      const category = categories.get(categoryId)
      if (!category) continue
      const spent = spentBy.get(categoryId)
      const spentCents = spent?.spentCents ?? 0
      const envelopes = paidBy.get(categoryId) ?? []
      const envelopePaidCents = sum(envelopes.map((p) => p.paidCents))
      // The envelopes add what they paid to the month's budget (ADR 0008).
      const ownSpentCents = spentCents - envelopePaidCents
      items.push({
        categoryId,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        targetCents: target.monthlyTargetCents,
        effectiveFrom: toMonth(target.effectiveFrom),
        note: target.note,
        tracked: target.tracked ?? false,
        spentCents,
        spentExcludingOneOffsCents: spent?.spentExcludingOneOffsCents ?? 0,
        grossSpentCents: spent?.grossSpentCents ?? 0,
        prepaid: prepaid.get(categoryId) ?? [],
        envelopePaidCents,
        envelopes,
        remainingCents: target.monthlyTargetCents - ownSpentCents,
        percentUsed: percentUsed(ownSpentCents, target.monthlyTargetCents),
        status: budgetStatus(ownSpentCents, target.monthlyTargetCents),
      })
    }
    items.sort(
      (a, b) =>
        b.spentCents / b.targetCents - a.spentCents / a.targetCents ||
        a.name.localeCompare(b.name, 'fr'),
    )

    const targetCents = sum(items.map((item) => item.targetCents))
    const spentCents = sum(items.map((item) => item.spentCents))
    const envelopePaidCents = sum(items.map((item) => item.envelopePaidCents))
    const ownSpentCents = spentCents - envelopePaidCents

    const unbudgeted: UnbudgetedCategoryDto[] = spending
      .filter(
        (row) =>
          (row.categoryId === null || !targets.has(row.categoryId)) &&
          row.spentCents !== 0,
      )
      .map((row) => {
        const category = row.categoryId
          ? categories.get(row.categoryId)
          : undefined
        return {
          categoryId: row.categoryId,
          slug: category?.slug ?? null,
          name: category?.name ?? null,
          color: category?.color ?? null,
          icon: category?.icon ?? null,
          budgetable: category?.kind === 'expense',
          spentCents: row.spentCents,
        }
      })
      .sort((a, b) => b.spentCents - a.spentCents)

    const incomeSide = incomeLines(
      period,
      ofKind(inEffect, categories, 'income'),
      categories,
      income,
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
        budgetedExpensesCents: targetCents,
        toSaveCents:
          incomeSide.items.length > 0 ? plannedIncomeCents - targetCents : null,
      },
      totals: {
        targetCents,
        spentCents,
        spentExcludingOneOffsCents: sum(
          items.map((item) => item.spentExcludingOneOffsCents),
        ),
        envelopePaidCents,
        remainingCents: targetCents - ownSpentCents,
        percentUsed: percentUsed(ownSpentCents, targetCents),
        status:
          targetCents > 0 ? budgetStatus(ownSpentCents, targetCents) : null,
        budgetCount: items.length,
        overCount: items.filter((item) => item.status === 'over').length,
        warningCount: items.filter((item) => item.status === 'warning').length,
      },
      unbudgeted: {
        totalCents: sum(unbudgeted.map((row) => row.spentCents)),
        categoryCount: unbudgeted.length,
        top: unbudgeted
          .filter((row) => row.spentCents > 0)
          .slice(0, UNBUDGETED_TOP_COUNT),
      },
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
    // Lines: a split transaction counts in each of its categories.
    const t = transactionLinesView
    const [rows, spending, categories, paid] = await Promise.all([
      this.budgetRows(executor, month),
      executor
        .select({
          categoryId: t.categoryId,
          spentCents: spentSum(),
          manualCents: spentSum(eq(t.manual, true)),
        })
        .from(t)
        .where(
          and(
            eq(t.kind, 'expense'),
            gte(t.bookingDate, monthStart(month)),
            lt(t.bookingDate, monthStart(shiftMonth(month, 1))),
          ),
        )
        .groupBy(t.categoryId),
      this.categories(executor),
      envelopePaid(
        executor,
        monthStart(month),
        monthStart(shiftMonth(month, 1)),
      ),
    ])
    const spentBy = new Map(spending.map((row) => [row.categoryId, row]))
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
    const [rows, spending, categories, income] = await Promise.all([
      this.budgetRows(executor, last),
      this.spending(executor, months[0], last),
      this.categories(executor),
      this.income(executor, months[0], last),
    ])
    const inEffect = new Map(
      months.map((month) => [month, targetsInEffect(rows, month)]),
    )
    const targetsByMonth = new Map(
      months.map((month) => [
        month,
        ofKind(inEffect.get(month)!, categories, 'expense'),
      ]),
    )
    const plannedByMonth = new Map(
      months.map((month) => [
        month,
        ofKind(inEffect.get(month)!, categories, 'income'),
      ]),
    )
    const received = new Map(
      income.map((row) => [
        `${row.month}|${row.categoryId}`,
        row.receivedCents,
      ]),
    )
    const receivedIn = (month: string, categoryId: string) =>
      received.get(`${month}|${categoryId}`) ?? 0
    const spent = new Map(
      spending.map((row) => [`${row.month}|${row.categoryId}`, row.spentCents]),
    )
    const spentIn = (month: string, categoryId: string) =>
      spent.get(`${month}|${categoryId}`) ?? 0

    const budgeted = new Set<string>()
    for (const targets of targetsByMonth.values()) {
      for (const categoryId of targets.keys()) budgeted.add(categoryId)
    }

    const historyCategories = [...budgeted]
      .flatMap((categoryId) => {
        const category = categories.get(categoryId)
        return category ? [category] : []
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((category) => ({
        categoryId: category.id,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        months: months.map((month) => {
          const target =
            targetsByMonth.get(month)!.get(category.id)?.monthlyTargetCents ??
            null
          const spentCents = spentIn(month, category.id)
          return {
            month,
            targetCents: target,
            spentCents,
            status: target === null ? null : budgetStatus(spentCents, target),
          }
        }),
      }))

    const planned = new Set<string>()
    for (const lines of plannedByMonth.values()) {
      for (const categoryId of lines.keys()) planned.add(categoryId)
    }
    const incomeCategories = [...planned]
      .map((categoryId) => categories.get(categoryId)!)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((category) => ({
        categoryId: category.id,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        months: months.map((month) => ({
          month,
          plannedCents:
            plannedByMonth.get(month)!.get(category.id)?.monthlyTargetCents ??
            null,
          receivedCents: receivedIn(month, category.id),
        })),
      }))

    const totals = months.map((month) => {
      const targets = [...targetsByMonth.get(month)!.values()]
      const targetCents = sum(targets.map((t) => t.monthlyTargetCents))
      const spentCents = sum(targets.map((t) => spentIn(month, t.categoryId)))
      const lines = [...plannedByMonth.get(month)!.values()]
      const plannedIncomeCents = sum(lines.map((l) => l.monthlyTargetCents))
      return {
        month,
        targetCents,
        spentCents,
        status: targetCents > 0 ? budgetStatus(spentCents, targetCents) : null,
        plannedIncomeCents,
        receivedIncomeCents: sum(
          lines.map((l) => receivedIn(month, l.categoryId)),
        ),
        plannedSavingsCents:
          lines.length > 0 ? plannedIncomeCents - targetCents : null,
      }
    })

    return {
      months,
      categories: historyCategories,
      income: incomeCategories,
      totals,
    }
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
      this.budgetRows(executor, month),
      this.spending(executor, months[0], months.at(-1)!),
      this.categories(executor),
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
      const start = monthStart(effectiveFrom)
      let note = dto.note
      // Income has no envelope.
      let tracked = kind === 'income' ? false : dto.tracked
      if (note === undefined || tracked === undefined) {
        const [inEffect] = await tx
          .select({ note: budgetsTable.note, tracked: budgetsTable.tracked })
          .from(budgetsTable)
          .where(
            and(
              eq(budgetsTable.categoryId, categoryId),
              lte(budgetsTable.effectiveFrom, start),
            ),
          )
          .orderBy(sql`${budgetsTable.effectiveFrom} desc`)
          .limit(1)
        if (note === undefined) note = inEffect?.note ?? null
        tracked ??= inEffect?.tracked ?? false
      }
      const [row] = await tx
        .insert(budgetsTable)
        .values({
          categoryId,
          effectiveFrom: start,
          monthlyTargetCents: dto.monthlyTargetCents,
          note,
          tracked,
        })
        .onConflictDoUpdate({
          target: [budgetsTable.categoryId, budgetsTable.effectiveFrom],
          set: { monthlyTargetCents: dto.monthlyTargetCents, note, tracked },
        })
        .returning(budgetColumns)
      return {
        id: row.id,
        categoryId: row.categoryId,
        effectiveFrom: toMonth(row.effectiveFrom),
        monthlyTargetCents: row.monthlyTargetCents!,
        note: row.note,
        tracked: row.tracked,
      }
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
      const start = monthStart(from)
      const rows = await tx
        .select(budgetColumns)
        .from(budgetsTable)
        .where(eq(budgetsTable.categoryId, categoryId))
        .orderBy(asc(budgetsTable.effectiveFrom))
      if (rows.length === 0) {
        throw new NotFoundException('No budget for this category')
      }
      const later = rows.filter((row) => row.effectiveFrom >= start)
      if (later.length > 0) {
        await tx.delete(budgetsTable).where(
          inArray(
            budgetsTable.id,
            later.map((row) => row.id),
          ),
        )
      }
      const before = rows.filter((row) => row.effectiveFrom < start).at(-1)
      if (before && before.monthlyTargetCents !== null) {
        await tx.insert(budgetsTable).values({
          categoryId,
          effectiveFrom: start,
          monthlyTargetCents: null,
        })
      }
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
      this.budgetRows(executor, month),
      this.categories(executor),
      this.incomeCredits(executor),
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

  /** Income per month and category (null = uncategorized), `first`–`last`. */
  private async income(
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
          sql<number>`coalesce(sum(${t.amountCents}), 0)::bigint`.mapWith(
            Number,
          ),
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
  private async incomeCredits(executor: Executor): Promise<IncomeCredit[]> {
    const r = recurringItemsTable
    const rows = await executor
      .select({
        categoryId: r.categoryId,
        name: r.name,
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

  /** Every budget row that can be in effect up to `last` (a small table). */
  private async budgetRows(
    executor: Executor,
    last: string,
  ): Promise<BudgetRow[]> {
    return executor
      .select(budgetColumns)
      .from(budgetsTable)
      .where(lte(budgetsTable.effectiveFrom, monthStart(last)))
  }

  /** Spending per month and category (null = uncategorized), `first`–`last`. */
  private async spending(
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
      .where(
        and(
          eq(t.kind, 'expense'),
          gte(t.bookingDate, monthStart(first)),
          lt(t.bookingDate, monthStart(shiftMonth(last, 1))),
        ),
      )
      .groupBy(month, t.categoryId)
  }

  /**
   * Prepaid subscription payments (#314) of `month` per category: they count
   * in its spending, the budget page names them.
   */
  private async prepaid(
    executor: Executor,
    month: string,
  ): Promise<Map<string, BudgetPrepaidDto[]>> {
    const t = transactionLinesView
    const rows = await executor
      .select({
        categoryId: t.categoryId,
        recurringItemId: recurringItemsTable.id,
        name: recurringItemsTable.name,
        termMonths: recurringItemsTable.termMonths,
        amountCents: spentSum(),
      })
      .from(t)
      .innerJoin(
        recurringItemsTable,
        eq(recurringItemsTable.id, t.prepaidItemId),
      )
      .where(
        and(
          eq(t.kind, 'expense'),
          gte(t.bookingDate, monthStart(month)),
          lt(t.bookingDate, monthStart(shiftMonth(month, 1))),
        ),
      )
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

  private async categories(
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

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
