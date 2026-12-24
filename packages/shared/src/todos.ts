/**
 * « À faire » (#949) as both apps write it: one line a task, a few words,
 * a date or an amount under them, a count. Each app adds the icon and the
 * page the line opens.
 */
import { formatWholeEuros } from './money'
import { formatShortDay } from './period'

/**
 * One thing « À faire » lists, as `GET /dashboard/todos` returns it (#532:
 * the rule lives in the API, `dashboard/todos/todos.ts`, shared with the
 * MCP). The generated `TodoDto` has every field optional; this union says
 * which ones each kind carries.
 */
export type Todo =
  | { kind: 'import'; dataUntil: string | null; ageDays: number | null }
  | {
      kind: 'bank_consent'
      id: string
      name: string
      endsOn: string
      ended: boolean
    }
  | { kind: 'close'; month: string; missing: number }
  | { kind: 'budget'; month: string }
  | { kind: 'review'; count: number }
  | { kind: 'capture'; count: number }
  | {
      kind: 'repayment'
      count: number
      contactName: string
      amountCents: number
    }
  | { kind: 'renewal'; id: string; name: string; renewalDate: string }
  | { kind: 'subscriptions'; count: number }
  | { kind: 'values'; count: number }
  | { kind: 'balances'; count: number }

/** What blocks the figures in `warning`, the rest calm. */
export type TodoTone = 'warning' | 'primary' | 'info'

export interface TodoLine {
  key: string
  tone: TodoTone
  title: string
  /** A date or an amount under the title: no sentence. */
  aside?: string
  /** How many, as the app's count badge at the end. */
  count?: number
}

const monthName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-10` → « octobre ». */
function formatMonthName(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return monthName.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

/** The tasks that are a count of items. */
const COUNTED = {
  review: { tone: 'primary', title: 'Opérations à revoir' },
  // Payments captured on the phone (#1017), waiting to be confirmed.
  capture: { tone: 'primary', title: 'À confirmer' },
  subscriptions: { tone: 'info', title: 'Abonnements détectés' },
  // « Solde seul » accounts (#775): « Mes soldes », all at once.
  balances: { tone: 'warning', title: 'Mes soldes' },
  values: { tone: 'info', title: 'Valeur des placements' },
} as const satisfies Record<string, Pick<TodoLine, 'tone' | 'title'>>

type CountedTodo = Extract<Todo, { kind: keyof typeof COUNTED }>
const isCounted = (todo: Todo): todo is CountedTodo => todo.kind in COUNTED

export function todoLine(todo: Todo, today: string): TodoLine {
  if (isCounted(todo))
    return { key: todo.kind, count: todo.count, ...COUNTED[todo.kind] }
  return datedLine(todo, today.slice(0, 4))
}

function datedLine(todo: Exclude<Todo, CountedTodo>, year: string): TodoLine {
  switch (todo.kind) {
    case 'import':
      return {
        key: 'import',
        tone: 'warning',
        title: 'Importer un relevé',
        // How far the bank data goes.
        aside:
          todo.dataUntil === null
            ? undefined
            : formatShortDay(todo.dataUntil, year),
      }
    // A bank connection to renew (#1315): the bank asks for it again.
    case 'bank_consent':
      return {
        key: `bank-consent-${todo.id}`,
        tone: 'warning',
        title: todo.name,
        aside: todo.ended
          ? 'À renouveler'
          : `Jusqu’au ${formatShortDay(todo.endsOn, year)}`,
      }
    case 'close':
      return {
        key: 'close',
        tone: 'warning',
        title: `Clôturer ${formatMonthName(todo.month)}`,
      }
    case 'budget':
      return {
        key: 'budget',
        tone: 'primary',
        title: `Budget de ${formatMonthName(todo.month)}`,
      }
    case 'repayment':
      return {
        key: 'repayment',
        tone: 'info',
        title:
          todo.count > 1
            ? 'Remboursements à lier'
            : `Remboursement de ${todo.contactName}`,
        count: todo.count > 1 ? todo.count : undefined,
        aside: todo.count > 1 ? undefined : formatWholeEuros(todo.amountCents),
      }
    case 'renewal':
      return {
        key: `renewal-${todo.id}`,
        tone: 'info',
        title: todo.name,
        // The day it renews.
        aside: formatShortDay(todo.renewalDate, year),
      }
  }
}
