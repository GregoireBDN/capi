import { Injectable } from '@nestjs/common'
import { and, eq, inArray, isNull, lte } from 'drizzle-orm'
import { monthStart } from '#/common/calendar'
import { dataUntilByAccount } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import { budgetsTable, categoriesTable } from '#/database/schema'
import { RecurringService } from '#/recurring/recurring.service'
import { targetsInEffect } from './budget-math'
import { BudgetsService } from './budgets.service'
import type {
  BudgetFixedChargesDto,
  BudgetPrepareDto,
  BudgetPreparedDto,
} from './dto/fixed-charges.dto'
import {
  type CategoryFixedCharges,
  fixedChargesByCategory,
  preparedTargetCents,
} from './fixed-charges'

/**
 * Budget and Abonnements together (#999, the owner's « A · Dans chaque
 * ligne »): the subscriptions and fixed charges of each budget line, and
 * targets prepared from them plus the average of the rest.
 */
@Injectable()
export class BudgetFixedChargesService {
  /** Clock for the data's horizons; replaced in tests. */
  now: () => Date = () => new Date()

  constructor(
    private readonly database: DatabaseService,
    private readonly recurring: RecurringService,
    private readonly budgets: BudgetsService,
  ) {}

  /** The month's charges of the confirmed debits, per expense category. */
  async month(month: string): Promise<BudgetFixedChargesDto> {
    const lines = await this.lines(month)
    return {
      month,
      items: lines.map(({ categoryId, charges, fixedCents, toComeCents }) => ({
        categoryId,
        charges,
        fixedCents,
        toComeCents,
      })),
    }
  }

  /**
   * « Préparer le budget »: every expense category with spending or fixed
   * charges, its target the month's fixed charges plus the average of the
   * rest (`preparedTargetCents`). Nothing is saved.
   */
  async prepare(month: string, months: number): Promise<BudgetPrepareDto> {
    const [suggestions, lines] = await Promise.all([
      this.budgets.suggest(month, months),
      this.lines(month),
    ])
    const fixed = new Map(lines.map((line) => [line.categoryId, line]))
    const items: BudgetPreparedDto[] = suggestions.items.map((item) => {
      const line = fixed.get(item.categoryId) ?? null
      fixed.delete(item.categoryId)
      return {
        ...item,
        ...preparedTargetCents(item.averageCents, line),
        fixedCents: line?.fixedCents ?? 0,
        charges: line?.charges ?? [],
      }
    })
    // Categories with fixed charges and no past spending (a new
    // subscription): the charges alone.
    const current = await this.currentTargets(month)
    for (const category of await this.categories([...fixed.keys()])) {
      const line = fixed.get(category.categoryId)!
      items.push({
        ...category,
        averageCents: 0,
        ...preparedTargetCents(0, line),
        currentTargetCents: current.get(category.categoryId) ?? null,
        fixedCents: line.fixedCents,
        charges: line.charges,
      })
    }
    return {
      ...suggestions,
      items: items
        .filter((item) => item.suggestedCents > 0)
        .sort(
          (a, b) =>
            b.suggestedCents - a.suggestedCents ||
            a.name.localeCompare(b.name, 'fr'),
        ),
    }
  }

  private async lines(month: string): Promise<CategoryFixedCharges[]> {
    const [items, horizons] = await Promise.all([
      this.recurring.list('confirmed'),
      dataUntilByAccount(this.database.db, this.now()),
    ])
    const lines = fixedChargesByCategory(items, month, horizons)
    const expense = new Set(
      (await this.categories(lines.map((line) => line.categoryId))).map(
        (category) => category.categoryId,
      ),
    )
    return lines.filter((line) => expense.has(line.categoryId))
  }

  /** The expense targets in effect for `month`, per category. */
  private async currentTargets(month: string): Promise<Map<string, number>> {
    const rows = await this.database.db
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

  /** The expense categories among `ids` still in use. */
  private async categories(ids: string[]) {
    if (ids.length === 0) return []
    const c = categoriesTable
    return this.database.db
      .select({
        categoryId: c.id,
        slug: c.slug,
        name: c.name,
        color: c.color,
        icon: c.icon,
      })
      .from(c)
      .where(
        and(inArray(c.id, ids), eq(c.kind, 'expense'), isNull(c.archivedAt)),
      )
  }
}
