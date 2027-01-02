/**
 * « À faire » (#949, #1868) as both apps write it: what each task is called.
 * Each app adds the icon and what is done on the spot; the order in which
 * they come and « Plus tard » are in `todo-run.ts`.
 */
import { monthWord, ofMonth } from './calendar'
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
  | { kind: 'dividends'; count: number }
  | { kind: 'values'; count: number }
  | { kind: 'balances'; count: number }

/** What blocks the figures in `warning`, the rest calm. */
export type TodoTone = 'warning' | 'primary' | 'info'

/** Documents left halfway (`document-filing.ts`, `next-steps.ts`). */
export interface TodoLine {
  key: string
  tone: TodoTone
  title: string
  /** A date or an amount under the title: no sentence. */
  aside?: string
  /** How many, as the app's count badge at the end. */
  count?: number
}

/** One step of « À faire » (#1868): its place in the run, its name. */
export interface TodoStep {
  key: string
  title: string
}

/** The tasks that are the same words whatever they hold. */
const TITLES = {
  balances: 'Mes soldes',
  import: 'Relevé de la banque',
  values: 'Mes placements',
} as const satisfies Partial<Record<Todo['kind'], string>>

/** The tasks said in the singular or the plural. */
const COUNTED = {
  review: ['Opération à classer', 'Opérations à classer'],
  // Payments captured on the phone (#1017), waiting for their category.
  capture: ['Paiement noté', 'Paiements notés'],
  repayment: ['Remboursement trouvé', 'Remboursements trouvés'],
  // What the titles held paid (#1658).
  dividends: ['Dividende trouvé', 'Dividendes trouvés'],
  subscriptions: ['Abonnement trouvé', 'Abonnements trouvés'],
} as const satisfies Partial<Record<Todo['kind'], readonly [string, string]>>

/** What a task is called, and what tells it from the others. */
export function todoStep(todo: Todo): TodoStep {
  switch (todo.kind) {
    case 'balances':
    case 'import':
    case 'values':
      return { key: todo.kind, title: TITLES[todo.kind] }
    // A bank connection to renew (#1315): the bank asks for it again.
    case 'bank_consent':
      return {
        key: `bank-consent-${todo.id}`,
        title: `Renouveler ${todo.name}`,
      }
    case 'renewal':
      return { key: `renewal-${todo.id}`, title: `Renouveler ${todo.name} ?` }
    case 'close':
      return { key: 'close', title: `Clôturer ${monthWord(todo.month)}` }
    case 'budget':
      return { key: 'budget', title: `Budget ${ofMonth(todo.month)}` }
    default:
      return {
        key: todo.kind,
        title: COUNTED[todo.kind][todo.count > 1 ? 1 : 0],
      }
  }
}

/** How much is left of documents waiting in Capi: under their name. */
export const leftWords = ({ aside, count = 0 }: TodoLine) =>
  aside ?? (count > 1 ? `${count} restants` : undefined)

/** What the bank asks for, how old the statement is: under the task's name. */
export function todoSub(
  todo: Extract<Todo, { kind: 'import' | 'bank_consent' | 'budget' }>,
  today: string,
): string | undefined {
  const year = today.slice(0, 4)
  switch (todo.kind) {
    case 'import':
      return todo.dataUntil
        ? `Depuis le ${formatShortDay(todo.dataUntil, year)}`
        : undefined
    case 'bank_consent':
      return todo.ended
        ? 'Connexion finie'
        : `Connectée jusqu’au ${formatShortDay(todo.endsOn, year)}`
    case 'budget':
      return `Combien pour chaque dépense en ${monthWord(todo.month)}`
  }
}
