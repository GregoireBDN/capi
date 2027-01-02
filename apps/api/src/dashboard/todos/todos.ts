import type { ConsentToRenew } from '#/bank-connections'
import { daysBetween } from '#/common/calendar'
/**
 * The dashboard's « À faire » (#405, #495), moved from the web app to the API
 * (#532) so that the web and the MCP list the same things. A pure function,
 * tested apart from the reads that feed it (`todos.service.ts`).
 */

/**
 * Bank data older than this many days is stale: « À faire » asks for an
 * import (as the forecast does with `FORECAST_STALE_AFTER_DAYS`). The web
 * keeps the same constant for its « données au … » notes.
 */
export const BANK_STALE_AFTER_DAYS = 7

/** True when the bank data stops more than `BANK_STALE_AFTER_DAYS` before today. */
export function isBankDataStale(
  dataUntil: string | null,
  today: string,
): boolean {
  return (
    dataUntil !== null && daysBetween(dataUntil, today) > BANK_STALE_AFTER_DAYS
  )
}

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

export type TodoKind = Todo['kind']

export const TODO_KINDS: readonly TodoKind[] = [
  'bank_consent',
  'import',
  'close',
  'budget',
  'review',
  'capture',
  'repayment',
  'renewal',
  'subscriptions',
  'dividends',
  'values',
  'balances',
]

export interface TodoInput {
  /** Today in Europe/Paris. */
  today: string
  /** The latest bank data of every account (`coverageSummary`). */
  dataUntil: string | null
  /** Whether the owner has an account fed by imports. */
  hasBankAccount: boolean
  /** Bank consents over or about to be (#1315), soonest first. */
  consents: ConsentToRenew[]
  /**
   * The month before the current one: closed or not, its accounts left to
   * update and whether the month after it (the current one) has a budget.
   * Null when it has no data (only a month with data can be closed).
   */
  previous: {
    month: string
    closed: boolean
    missing: number
    nextMonthBudgeted: boolean
  } | null
  reviewCount: number
  /** Payments captured on the phone, waiting in « Paiements notés » (#1017). */
  toConfirm: number
  /** Recent transfers that look like a repayment (« À revoir »). */
  repayments: Array<{ contactName: string; amountCents: number }>
  /** Prepaid plans renewing soon, not decided yet. */
  renewals: Array<{ id: string; name: string; renewalDate: string }>
  /** Recurring series detected and not confirmed or dismissed yet. */
  suggestedSubscriptions: number
  /** Dividends found on the titles held, not confirmed or refused (#1658). */
  foundDividends: number
  /** Investment accounts whose value is older than their update rhythm. */
  staleValues: number
  /**
   * « Solde seul » accounts (#775) whose typed balance is older than a month
   * or missing: « Mes soldes » asks for them all at once.
   */
  staleBalances: number
}

function consentTodo({ id, bankName, endsOn, ended }: ConsentToRenew): Todo {
  return { kind: 'bank_consent', id, name: bankName, endsOn, ended }
}

/** A to-do that is a count, when there is one. */
const some = (
  kind: 'subscriptions' | 'dividends' | 'values',
  count: number,
): Todo[] => (count > 0 ? [{ kind, count }] : [])

/**
 * The things to do, in the order they are done: typed balances due (« Mes
 * soldes », #775), a bank consent to renew (#1315) and a stale import
 * (every figure below depends on them), the review queue, the payments
 * captured on the phone (« Paiements notés »), repayments to link, prepaid
 * renewals, detected subscriptions to check, dividends found (#1658),
 * investment values to update, then last month to close, or the current month's budget once it is
 * (#1868: the apps walk through this list step by step). Empty when all is
 * done.
 */
export function buildTodos(input: TodoInput): Todo[] {
  const todos: Todo[] = []
  // Typed balances first, like an import: the totals depend on them.
  if (input.staleBalances > 0) {
    todos.push({ kind: 'balances', count: input.staleBalances })
  }
  // Then what stops a connected account: without its consent it is not read.
  todos.push(...input.consents.map(consentTodo))
  if (input.hasBankAccount) {
    if (input.dataUntil === null) {
      todos.push({ kind: 'import', dataUntil: null, ageDays: null })
    } else if (isBankDataStale(input.dataUntil, input.today)) {
      todos.push({
        kind: 'import',
        dataUntil: input.dataUntil,
        ageDays: daysBetween(input.dataUntil, input.today),
      })
    }
  }
  if (input.reviewCount > 0) {
    todos.push({ kind: 'review', count: input.reviewCount })
  }
  if (input.toConfirm > 0) {
    todos.push({ kind: 'capture', count: input.toConfirm })
  }
  if (input.repayments.length > 0) {
    const [first] = input.repayments
    todos.push({
      kind: 'repayment',
      count: input.repayments.length,
      contactName: first.contactName,
      amountCents: first.amountCents,
    })
  }
  for (const renewal of [...input.renewals].sort((a, b) =>
    a.renewalDate.localeCompare(b.renewalDate),
  )) {
    todos.push({ kind: 'renewal', ...renewal })
  }
  todos.push(
    ...some('subscriptions', input.suggestedSubscriptions),
    ...some('dividends', input.foundDividends),
    ...some('values', input.staleValues),
  )
  // Last (#1868): a month is closed, and the next one planned, once the rest
  // is in it.
  const previous = input.previous
  if (previous && !previous.closed) {
    todos.push({
      kind: 'close',
      month: previous.month,
      missing: previous.missing,
    })
  } else if (previous && !previous.nextMonthBudgeted) {
    todos.push({ kind: 'budget', month: input.today.slice(0, 7) })
  }
  return todos
}
