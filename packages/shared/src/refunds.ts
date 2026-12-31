import { KIND_LABELS } from './transaction-labels'
import type { TransactionKind } from './transaction-labels'
import { isRefundPart } from './transaction-split'

/**
 * A refund is not a category (#1834): it is money in that gives back
 * something paid, filed in the category of what it pays back, so that it is
 * deducted from it. The kind that says so is `expense`, with the other sign.
 */

export const REFUND_LABEL = 'Remboursement'

/** Whether an operation gives back something paid. */
export function isRefund(item: {
  amountCents: number
  kind: TransactionKind
}): boolean {
  return isRefundPart(item, item.kind)
}

/** What a kind is called on a choice, where there is room for one word. */
const SHORT_LABELS: Record<TransactionKind, string> = {
  expense: 'Dépense',
  income: 'Revenu',
  transfer: 'Virement',
}

export interface KindChoice {
  kind: TransactionKind
  label: string
  /** « Remboursement »: the expense categories, for money in. */
  refund: boolean
}

/** The kinds in the order offered: what the sign says most often first. */
const KINDS_IN: readonly TransactionKind[] = ['income', 'expense', 'transfer']
const KINDS_OUT: readonly TransactionKind[] = ['expense', 'income', 'transfer']

/**
 * The kinds offered for an operation: money in is « Revenu » or
 * « Remboursement », never « Dépense ».
 */
export function kindChoices(
  moneyIn: boolean,
  kinds: readonly TransactionKind[] = KINDS_OUT,
): KindChoice[] {
  return (moneyIn ? KINDS_IN : KINDS_OUT)
    .filter((kind) => kinds.includes(kind))
    .map((kind) => {
      const refund = moneyIn && kind === 'expense'
      return { kind, label: refund ? REFUND_LABEL : SHORT_LABELS[kind], refund }
    })
}

const EDIT_TITLES: Record<TransactionKind, string> = {
  expense: 'Modifier la dépense',
  income: 'Modifier le revenu',
  transfer: 'Modifier le virement',
}

/** The editor's title. */
export function editTitleOf(kind: TransactionKind, moneyIn: boolean): string {
  return moneyIn && kind === 'expense'
    ? 'Modifier le remboursement'
    : EDIT_TITLES[kind]
}

/** The full name of a kind beside a category, or « Remboursement ». */
export function kindLabelOf(kind: TransactionKind, moneyIn: boolean): string {
  return moneyIn && kind === 'expense' ? REFUND_LABEL : KIND_LABELS[kind]
}
