import { Injectable } from '@nestjs/common'
import { count, sql } from 'drizzle-orm'
import { isImportedAccount } from '#/accounts'
import { consentsToRenew } from '#/bank-connections'
import { isJobWithoutText } from '#/common/encryption/user-text'
import { coverageSummary } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import { ownModuleStates } from '#/database/request-scope/module-switches'
import { transactionsTable } from '#/database/schema'
import { keepRepaymentsToLink, repaymentsToLinkCount } from '#/owed'
import { OwedService } from '#/owed/owed.service'
import { DividendProposalsService } from '#/positions'
import { RecurringService } from '#/recurring'
import { inCaptureInbox } from '#/transactions'
import { DashboardService } from '../dashboard.service'
import { buildTodos, type Todo, type TodoInput } from './todos'
import { todosShown } from './todos-shown'
import type { TodosDto } from './todos.dto'
import { parisMonth, parisToday, shiftMonth } from '#/common/calendar'

interface TodoList {
  today: string
  todos: Todo[]
}

/**
 * Gathers what « À faire » reads (#532): the reads the dashboard made one by
 * one in the web app before, now in one place for the web and the MCP. An
 * edge (ADR 0013 § 5, #984): a switched-off module's to-dos are neither read
 * nor listed (`todosShown`); it computes no figure.
 */
@Injectable()
export class TodosService {
  constructor(
    private readonly database: DatabaseService,
    private readonly dashboard: DashboardService,
    private readonly owed: OwedService,
    private readonly recurring: RecurringService,
    private readonly dividends: DividendProposalsService,
  ) {}

  async todos(now: Date = new Date()): Promise<TodosDto> {
    return this.list(now)
  }

  /** Everything to do, as the app shows it: reads the user's own text. */
  private async list(now: Date): Promise<TodoList> {
    const { modules, ...facts } = await this.facts(now)
    const [repayments, recurring, dividends] = await Promise.all([
      modules['shared-expenses']
        ? this.owed.repaymentSuggestions(now)
        : Promise.resolve([]),
      modules.subscriptions
        ? this.recurring.list(undefined, facts.today)
        : Promise.resolve([]),
      modules.investments ? this.dividends.list(now) : Promise.resolve([]),
    ])
    // Kept for the reminder, whose job reads no label (#1374). A switch
    // hides (ADR 0013): with the module off, what was kept stays.
    if (modules['shared-expenses']) {
      await keepRepaymentsToLink(
        this.database.db,
        repayments.map((repayment) => repayment.transactionId),
      )
    }
    const todos = buildTodos({
      ...facts,
      repayments,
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
      foundDividends: dividends.length,
    })
    return { today: facts.today, todos: todosShown(todos, modules) }
  }

  /**
   * The same list for the reminders (#724), which run in a job: without
   * what needs the user's own text, which a job never reads (#749, #1368).
   * The subscriptions' and the dividends' to-dos have no reminder here. A repayment is found by
   * its bank label: for a user whose text is encrypted, the job counts the
   * transfers their last reading of « À faire » kept and that are still to
   * link (#1374), so one that came since waits for their next visit.
   */
  async forReminders(now: Date = new Date()): Promise<TodoList> {
    const { modules, ...facts } = await this.facts(now)
    const todos = buildTodos({
      ...facts,
      repayments: modules['shared-expenses']
        ? await this.repaymentsForReminders(now)
        : [],
      renewals: [],
      suggestedSubscriptions: 0,
      foundDividends: 0,
    })
    return { today: facts.today, todos: todosShown(todos, modules) }
  }

  /** As many repayments as there are to link; a reminder says no name. */
  private async repaymentsForReminders(
    now: Date,
  ): Promise<TodoInput['repayments']> {
    if (!isJobWithoutText()) return this.owed.repaymentSuggestions(now)
    const count = await repaymentsToLinkCount(this.database.db, now)
    return Array.from({ length: count }, () => ({
      contactName: '',
      amountCents: 0,
    }))
  }

  /** What both lists read: dates and counts, never a label or a note. */
  private async facts(now: Date) {
    const today = parisToday(now)
    const previousMonth = shiftMonth(parisMonth(now), -1)
    const [modules, overview, closing, coverage, captured, consents] =
      await Promise.all([
        ownModuleStates(this.database.db),
        this.dashboard.overview(undefined, { now }),
        this.dashboard.closing(previousMonth, now),
        coverageSummary(this.database.db, now),
        this.captured(),
        consentsToRenew(this.database.db, now),
      ])
    return {
      today,
      modules,
      dataUntil: coverage.dataUntil,
      hasBankAccount: overview.accounts.some(isImportedAccount),
      // Only a month that has data can be closed.
      previous: coverage.months.includes(previousMonth)
        ? { month: previousMonth, ...closing }
        : null,
      reviewCount: overview.reviewCount - captured.inReview,
      toConfirm: captured.toConfirm,
      consents,
      staleValues: overview.accounts.filter(
        (account) => account.group === 'investments' && account.stale,
      ).length,
      staleBalances: overview.accounts.filter(
        (account) => account.balanceOnly && account.stale,
      ).length,
    }
  }

  /**
   * Payments captured on the phone, waiting in « Paiements notés » (#1017, a
   * maybe declined one too, #1865), and how many of them are in the review queue too: asked once (#1868).
   */
  private async captured(): Promise<{ toConfirm: number; inReview: number }> {
    const { needsReview } = transactionsTable
    const [counts] = await this.database.db
      .select({
        toConfirm: count(),
        inReview: sql<number>`count(*) filter (where ${needsReview})::int`,
      })
      .from(transactionsTable)
      .where(inCaptureInbox())
    return counts
  }
}
