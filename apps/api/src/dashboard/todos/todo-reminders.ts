import { Inject, Injectable, type OnModuleInit } from '@nestjs/common'
import { monthOf } from '#/common/calendar'
import type { NotificationMessage } from '#/notifications'
import {
  NotificationsService,
  type ReminderContext,
  type ReminderOutcome,
} from '#/notifications'
import type { Todo, TodoKind } from './todos'
import { TodosService } from './todos.service'

/**
 * Reminders from the dashboard's « À faire » (#724): each reads the same
 * list (`buildTodos`, by `TodosService.forReminders`), so the dashboard and the notification never
 * disagree, and goes once per occurrence (a statement gap, a month, a
 * count that grew). Texts never carry an amount, a balance, a bank label,
 * an account number or a contact's name.
 */

/** Pages the taps open (the dashboard's « À faire » links). */
const TODO_REMINDER_URLS = {
  import: '/import',
  budget: '/budget',
  review: '/transactions?review=true&month=all',
  values: '/accounts',
} as const

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})
const dayAndMonth = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-11` → `novembre`. */
export function frenchMonth(month: string): string {
  return monthName.format(new Date(`${month}-01T00:00:00Z`))
}

const plural = (count: number, one: string, many: string) =>
  count === 1 ? one : `${count} ${many}`

type TodoOf<K extends TodoKind> = Extract<Todo, { kind: K }>

function find<K extends TodoKind>(todos: Todo[], kind: K): TodoOf<K> | null {
  return (todos.find((todo) => todo.kind === kind) as TodoOf<K>) ?? null
}

/** « Relevé à importer »: once per statement gap, after the chosen delay. */
export function statementReminder(
  todos: Todo[],
  context: Pick<ReminderContext, 'staleAfterDays'>,
): ReminderOutcome {
  const todo = find(todos, 'import')
  if (!todo) return null
  if (todo.ageDays !== null && todo.ageDays <= (context.staleAfterDays ?? 7)) {
    return null
  }
  return {
    occurrence: todo.dataUntil ?? 'none',
    message: {
      title: 'Relevé à importer',
      body:
        todo.dataUntil === null
          ? 'Importe ton premier relevé'
          : `Dernier relevé au ${dayAndMonth.format(new Date(`${todo.dataUntil}T00:00:00Z`))}`,
      url: TODO_REMINDER_URLS.import,
    },
  }
}

/** « Clôturer le mois »: once per month to close. */
export function closeMonthReminder(todos: Todo[]): ReminderOutcome {
  const todo = find(todos, 'close')
  if (!todo) return null
  return {
    occurrence: todo.month,
    message: {
      title: 'Clôturer le mois',
      body:
        todo.missing > 0
          ? `Clôturer ${frenchMonth(todo.month)} : ${plural(todo.missing, 'un compte', 'comptes')} à mettre à jour avant`
          : `Clôturer ${frenchMonth(todo.month)}`,
      url: `/month-review?month=${todo.month}`,
    },
  }
}

/** « Préparer le budget »: once per month, after the close. */
export function prepareBudgetReminder(todos: Todo[]): ReminderOutcome {
  const todo = find(todos, 'budget')
  if (!todo) return null
  return {
    occurrence: todo.month,
    message: {
      title: 'Préparer le budget',
      body: `Préparer le budget de ${frenchMonth(todo.month)}`,
      url: TODO_REMINDER_URLS.budget,
    },
  }
}

/**
 * A count that goes again only once it grew: the last count is kept even
 * when nothing goes, so that a list emptied and filled again does.
 */
function grown(
  count: number,
  context: Pick<ReminderContext, 'lastOccurrence'>,
  atLeast: number,
  message: () => NotificationMessage,
): ReminderOutcome {
  const last = Number(context.lastOccurrence ?? '0')
  return {
    occurrence: String(count),
    message: count >= atLeast && count > last ? message() : null,
  }
}

/** « Opérations à revoir »: from the threshold, when the count grew. */
export function toReviewReminder(
  todos: Todo[],
  context: Pick<ReminderContext, 'lastOccurrence' | 'minCount'>,
): ReminderOutcome {
  const count = find(todos, 'review')?.count ?? 0
  return grown(count, context, context.minCount ?? 1, () => ({
    title: 'Opérations à revoir',
    body: `${plural(count, 'Une opération', 'opérations')} à revoir`,
    url: TODO_REMINDER_URLS.review,
  }))
}

/** « Remboursements à lier »: when there are more than last time. */
export function repaymentsReminder(
  todos: Todo[],
  context: Pick<ReminderContext, 'lastOccurrence'>,
): ReminderOutcome {
  const count = find(todos, 'repayment')?.count ?? 0
  return grown(count, context, 1, () => ({
    title: 'Remboursements à lier',
    body: `${plural(count, 'Un remboursement', 'remboursements')} à lier`,
    url: TODO_REMINDER_URLS.review,
  }))
}

/** « Valeurs des placements »: once a month while one is out of date. */
export function investmentValuesReminder(
  todos: Todo[],
  context: Pick<ReminderContext, 'today'>,
): ReminderOutcome {
  const todo = find(todos, 'values')
  if (!todo) return null
  return {
    occurrence: monthOf(context.today),
    message: {
      title: 'Valeurs des placements',
      body: `${plural(todo.count, 'Un placement', 'placements')} à mettre à jour`,
      url: TODO_REMINDER_URLS.values,
    },
  }
}

/** Each kind of #724 and the « À faire » it reads. */
export const TODO_REMINDERS: Record<
  string,
  (todos: Todo[], context: ReminderContext) => ReminderOutcome
> = {
  statement_to_import: statementReminder,
  close_month: closeMonthReminder,
  prepare_budget: prepareBudgetReminder,
  to_review: toReviewReminder,
  investment_values: investmentValuesReminder,
  repayments_to_link: repaymentsReminder,
}

@Injectable()
export class TodoReminders implements OnModuleInit {
  constructor(
    @Inject(TodosService) private readonly todos: TodosService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    for (const [kind, write] of Object.entries(TODO_REMINDERS)) {
      this.notifications.registerReminder(kind, async (context) => {
        const { todos } = await this.todos.forReminders(context.now)
        return write(todos, context)
      })
    }
  }
}
