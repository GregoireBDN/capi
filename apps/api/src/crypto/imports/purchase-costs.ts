import { headerKey } from '#/common/files/read-csv'
import type { ParseIssue } from '#/common/files/parse-issue'
import type {
  CardPurchase,
  RecurringPlan,
} from './parsers/binance-purchases.parser'
import { formatQuantity, parseQuantity } from './quantity'

/**
 * Gives `Buy Crypto With Fiat` lines of the Binance « Transactions » export
 * their EUR cost from a purchase history (#904). Pure: no I/O, no logging.
 *
 * The stored lines keep no Binance id (the remark is never read, and since
 * 2025 it says only `Ref`), so a purchase is found by what both files say:
 * - a card purchase: the line of the same coin and the very same quantity
 *   (8 decimals) credited from an hour before the order to six hours after
 *   it (the coins come a few seconds to a few minutes later); the nearest
 *   wins;
 * - a recurring plan: its executions are the first lines of its coin from
 *   its start, as many as `paid / per execution`, kept only when their
 *   quantities add up exactly to the plan's total. Each costs one execution.
 *
 * A line is used once per file. A cost already on the line is left as is
 * (re-importing the file changes nothing); only a missing one is filled.
 * Only EUR amounts are kept: a purchase paid in another currency is listed,
 * its cost left unknown.
 */

export const CARD_PURCHASE_OPERATION = 'buy crypto with fiat'
const BEFORE_MS = 60 * 60 * 1000
const AFTER_MS = 6 * 60 * 60 * 1000

/** A stored movement of the account, as the matching needs it. */
export interface StoredPurchase {
  id: string
  occurredAt: string
  wallet: string | null
  operation: string
  asset: string
  quantity: string
  eurCents: number | null
}

export interface PurchaseCostFill {
  /** Line of the purchase history. */
  lineNumber: number
  movement: StoredPurchase
  eurCents: number
  /** The line already has this cost: nothing to write. */
  already: boolean
}

export interface PurchaseCostMatch {
  fills: PurchaseCostFill[]
  issues: ParseIssue[]
}

export const NO_MATCH = 'Aucun achat correspondant dans l’historique importé'
export const NOT_EUR =
  'Payé dans une autre devise que l’euro : coût laissé inconnu'
export const OTHER_COST = 'Achat qui a déjà un autre coût : laissé tel quel'

function candidates(movements: readonly StoredPurchase[]): StoredPurchase[] {
  return movements
    .filter(
      (movement) =>
        headerKey(movement.operation) === CARD_PURCHASE_OPERATION &&
        (parseQuantity(movement.quantity) ?? 0n) > 0n,
    )
    .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
}

function fillOf(
  lineNumber: number,
  movement: StoredPurchase,
  eurCents: number,
  issues: ParseIssue[],
): PurchaseCostFill | null {
  if (movement.eurCents !== null && movement.eurCents !== eurCents) {
    issues.push({ lineNumber, message: OTHER_COST })
    return null
  }
  return {
    lineNumber,
    movement,
    eurCents,
    already: movement.eurCents === eurCents,
  }
}

const sameQuantity = (a: string, b: string) =>
  parseQuantity(a) !== null && parseQuantity(a) === parseQuantity(b)

export function matchCardPurchases(
  purchases: readonly CardPurchase[],
  movements: readonly StoredPurchase[],
): PurchaseCostMatch {
  const lines = candidates(movements)
  const used = new Set<string>()
  const fills: PurchaseCostFill[] = []
  const issues: ParseIssue[] = []
  for (const purchase of purchases) {
    const at = Date.parse(purchase.occurredAt)
    const found = lines
      .filter(
        (line) =>
          !used.has(line.id) &&
          line.asset === purchase.asset &&
          sameQuantity(line.quantity, purchase.quantity) &&
          Date.parse(line.occurredAt) >= at - BEFORE_MS &&
          Date.parse(line.occurredAt) <= at + AFTER_MS,
      )
      .sort(
        (a, b) =>
          Math.abs(Date.parse(a.occurredAt) - at) -
          Math.abs(Date.parse(b.occurredAt) - at),
      )[0]
    if (!found) {
      issues.push({ lineNumber: purchase.lineNumber, message: NO_MATCH })
      continue
    }
    used.add(found.id)
    if (purchase.currency !== 'EUR') {
      issues.push({ lineNumber: purchase.lineNumber, message: NOT_EUR })
      continue
    }
    const fill = fillOf(purchase.lineNumber, found, purchase.spentCents, issues)
    if (fill) fills.push(fill)
  }
  return { fills, issues: sortIssues(issues) }
}

export function matchRecurringPlans(
  plans: readonly RecurringPlan[],
  movements: readonly StoredPurchase[],
): PurchaseCostMatch {
  const lines = candidates(movements)
  const used = new Set<string>()
  const fills: PurchaseCostFill[] = []
  const issues: ParseIssue[] = []
  const ordered = [...plans].sort((a, b) =>
    a.startedAt.localeCompare(b.startedAt),
  )
  for (const plan of ordered) {
    const start = Date.parse(plan.startedAt) - BEFORE_MS
    const executions = plan.paidCents / plan.perExecutionCents
    const picked = lines
      .filter(
        (line) =>
          !used.has(line.id) &&
          line.asset === plan.asset &&
          Date.parse(line.occurredAt) >= start &&
          // A line another file already priced differently is not this plan's.
          (line.eurCents === null || line.eurCents === plan.perExecutionCents),
      )
      .slice(0, executions)
    const total = picked.reduce(
      (sum, line) => sum + (parseQuantity(line.quantity) ?? 0n),
      0n,
    )
    if (
      picked.length !== executions ||
      formatQuantity(total) !== plan.totalQuantity
    ) {
      issues.push({ lineNumber: plan.lineNumber, message: NO_MATCH })
      continue
    }
    for (const line of picked) used.add(line.id)
    if (plan.currency !== 'EUR') {
      issues.push({ lineNumber: plan.lineNumber, message: NOT_EUR })
      continue
    }
    for (const line of picked) {
      const fill = fillOf(plan.lineNumber, line, plan.perExecutionCents, issues)
      if (fill) fills.push(fill)
    }
  }
  return { fills, issues: sortIssues(issues) }
}

function sortIssues(issues: ParseIssue[]): ParseIssue[] {
  return issues.sort((a, b) => a.lineNumber - b.lineNumber)
}
