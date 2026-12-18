import { Injectable } from '@nestjs/common'
import { count, eq } from 'drizzle-orm'
import { isImportedAccount } from '#/accounts'
import { coverageSummary } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import { transactionsTable } from '#/database/schema'
import { OwedService } from '#/owed/owed.service'
import { RecurringService } from '#/recurring'
import { DashboardService } from '../dashboard.service'
import { buildTodos, type Todo } from './todos'
import type { TodosDto } from './todos.dto'
import { parisMonth, parisToday, shiftMonth } from '#/common/calendar'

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
    const previousMonth = shiftMonth(parisMonth(now), -1)
    const [overview, previous, coverage, repayments, recurring, toConfirm] =
      await Promise.all([
        this.dashboard.overview(undefined, { now }),
        this.dashboard.review(previousMonth, { now }),
        coverageSummary(this.database.db, now),
        this.owed.repaymentSuggestions(now),
        this.recurring.list(undefined, today),
        this.toConfirmCount(),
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
      toConfirm,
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

  /** Payments captured on the phone, waiting in « À confirmer » (#1017). */
  private async toConfirmCount(): Promise<number> {
    const [{ value }] = await this.database.db
      .select({ value: count() })
      .from(transactionsTable)
      .where(eq(transactionsTable.toConfirm, true))
    return value
  }
}
