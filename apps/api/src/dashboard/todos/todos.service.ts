import { Injectable } from '@nestjs/common'
import { isImportedAccount } from '#/accounts/accounts.service'
import { coverageSummary } from '#/coverage/coverage'
import { DatabaseService } from '#/database/database.service'
import { parisToday } from '#/investments/days'
import { OwedService } from '#/owed/owed.service'
import { RecurringService } from '#/recurring/recurring.service'
import { currentMonth, shiftMonth } from '../calendar'
import { DashboardService } from '../dashboard.service'
import { buildTodos, type Todo } from './todos'
import type { TodosDto } from './todos.dto'

/**
 * Gathers what « À faire » reads (#532): the reads the dashboard made one by
 * one in the web app before, now in one place for the web and the MCP.
 */
@Injectable()
export class TodosService {
  constructor(
    private readonly database: DatabaseService,
    private readonly dashboard: DashboardService,
    private readonly owed: OwedService,
    private readonly recurring: RecurringService,
  ) {}

  async todos(now: Date = new Date()): Promise<TodosDto> {
    return this.list(now)
  }

  /** The same list, typed for the reminders (#724). */
  async list(
    now: Date = new Date(),
  ): Promise<{ today: string; todos: Todo[] }> {
    const today = parisToday(now)
    const previousMonth = shiftMonth(currentMonth(now), -1)
    const [overview, previous, coverage, repayments, recurring] =
      await Promise.all([
        this.dashboard.overview(undefined, { now }),
        this.dashboard.review(previousMonth, { now }),
        coverageSummary(this.database.db, now),
        this.owed.repaymentSuggestions(now),
        this.recurring.list(undefined, today),
      ])
    const todos = buildTodos({
      today,
      dataUntil: coverage.dataUntil,
      hasBankAccount: overview.accounts.some(isImportedAccount),
      // Only a month that has data can be closed.
      previous: coverage.months.includes(previousMonth)
        ? {
            month: previousMonth,
            closed: previous.closedAt !== null,
            missing: previous.missing.length,
            nextMonthBudgeted: previous.nextMonthBudgeted,
          }
        : null,
      reviewCount: overview.reviewCount,
      repayments: repayments.map((suggestion) => ({
        contactName: suggestion.contactName,
        amountCents: suggestion.amountCents,
      })),
      renewals: recurring.flatMap((item) =>
        item.status === 'confirmed' &&
        item.renewalReminder &&
        item.renewalDate !== null
          ? [{ id: item.id, name: item.name, renewalDate: item.renewalDate }]
          : [],
      ),
      suggestedSubscriptions: recurring.filter(
        (item) => item.status === 'suggested',
      ).length,
      staleValues: overview.accounts.filter(
        (account) => account.group === 'investments' && account.stale,
      ).length,
      staleBalances: overview.accounts.filter(
        (account) => account.balanceOnly && account.stale,
      ).length,
    })
    return { today, todos }
  }
}
