import { Injectable } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { coverageSummary } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import { type RecurringItemDto, RecurringService } from '#/recurring'
import { SavingsService } from '#/savings'
import { SpendingService } from '#/spending'
import type {
  WelcomeMonthDto,
  WelcomeRecurringDto,
  WelcomeSummaryDto,
} from './dto/welcome.dto'
import {
  biggestCategories,
  type ShownMonth,
  shownMonth,
  suggestedModules,
} from './summary'

const MONTHS_IN_YEAR = 12

/**
 * What the welcome says about a first import (#1535): one month, where its
 * money went, what comes back and what was set aside. Every figure comes
 * from the service that owns it (`transaction_lines` through Dépenses, « Mis
 * de côté », Abonnements), so the welcome never counts differently from the
 * pages it leads to. Reads only; no switch of a module is read (ADR 0013);
 * never logs anything of the answer.
 */
@Injectable()
export class WelcomeService {
  constructor(
    private readonly database: DatabaseService,
    private readonly spending: SpendingService,
    private readonly savings: SavingsService,
    private readonly recurring: RecurringService,
  ) {}

  async summary(now: Date = new Date()): Promise<WelcomeSummaryDto> {
    const today = parisToday(now)
    const [coverage, items] = await Promise.all([
      coverageSummary(this.database.db, now),
      this.recurring.list(undefined, today),
    ])
    const shown = shownMonth(coverage.months, coverage.dataUntil, today)
    const [month, savedCents] = await Promise.all([
      shown === null ? null : this.month(shown),
      shown === null
        ? null
        : this.savings.movedIn(shown.month).then((moved) => moved.savingsCents),
    ])
    const recurring = recurringOf(items)
    return {
      month,
      recurring,
      savedCents,
      suggested: suggestedModules({
        recurringCount: recurring?.count ?? 0,
        savedCents: savedCents ?? 0,
      }),
    }
  }

  private async month(shown: ShownMonth): Promise<WelcomeMonthDto> {
    const spent = await this.spending.byCategory({
      month: shown.month,
      includeOneOffs: true,
    })
    const { top, restCents } = biggestCategories(
      spent.categories,
      spent.totalCents,
    )
    return {
      ...shown,
      expenseCents: spent.totalCents,
      categories: top.map((category) => ({
        categoryId: category.categoryId,
        slug: category.slug,
        name: category.name,
        color: category.color,
        icon: category.icon,
        spentCents: category.spentCents,
      })),
      restCents,
    }
  }
}

/** The recurring debits found and still running, and their cost a month. */
function recurringOf(
  items: readonly RecurringItemDto[],
): WelcomeRecurringDto | null {
  const debits = items.filter(
    (item) =>
      item.direction === 'debit' &&
      item.status !== 'dismissed' &&
      item.active &&
      !item.ended,
  )
  if (debits.length === 0) return null
  const yearlyCents = debits.reduce(
    (total, item) => total + item.ownYearlyCostCents,
    0,
  )
  return {
    count: debits.length,
    monthlyCents: Math.round(yearlyCents / MONTHS_IN_YEAR),
  }
}
