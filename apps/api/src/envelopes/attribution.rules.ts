import { BadRequestException } from '@nestjs/common'

/**
 * How an envelope's money is attributed (ADR 0008): what it may pay of an
 * expense or carry with a transfer out, and which categories a payment goes
 * to. Pure rules, 400 for an amount that breaks one. No I/O, no logging.
 */

/** One expense line of a transaction: its category and the owner's part. */
export interface PaidLine {
  readonly categoryId: string | null
  /** Signed cents, the owner's part (`transaction_lines.amount_cents`). */
  readonly amountCents: number
}

export interface CategoryPaid {
  readonly categoryId: string | null
  /** Positive cents: what the envelope paid in this category. */
  readonly paidCents: number
}

/**
 * What an envelope paid of a transaction (`spendCents`, the ledger row:
 * negative for an expense, positive for a refund), per category (ADR 0008
 * §5): its expense lines in their order, each at most its owner's part and
 * only lines of the same sign. What the lines cannot take is not attributed
 * (a share added after the envelope paid).
 */
export function attributeSpend(
  spendCents: number,
  lines: readonly PaidLine[],
): CategoryPaid[] {
  const sign = Math.sign(spendCents)
  let left = Math.abs(spendCents)
  const paid = new Map<string | null, number>()
  for (const line of lines) {
    if (left === 0) break
    if (Math.sign(line.amountCents) !== sign) continue
    const take = Math.min(left, Math.abs(line.amountCents))
    left -= take
    paid.set(line.categoryId, (paid.get(line.categoryId) ?? 0) - sign * take)
  }
  return [...paid].map(([categoryId, paidCents]) => ({
    categoryId,
    paidCents,
  }))
}

interface AmountLimits {
  /** Positive cents: the most the movement may carry. */
  readonly limit: number
  /** What the envelope holds on the account, or null when it doesn't matter. */
  readonly held: number | null
  /** The refusal when the amount is over `limit`. */
  readonly over: string
}

/** Refuses an amount over the limit, over what the envelope holds, or none. */
function checkAmount(amount: number, { limit, held, over }: AmountLimits) {
  if (amount > limit) throw new BadRequestException(over)
  if (held !== null && amount > held) {
    throw new BadRequestException(
      'More than the envelope holds on this account',
    )
  }
  if (amount <= 0) {
    throw new BadRequestException('The envelope holds nothing on this account')
  }
}

export interface ExpenseAttach {
  /** Signed cents of the expense (negative; positive for a refund). */
  readonly amountCents: number
  /** Signed cents: the owner's part of it (`transaction_lines`). */
  readonly ownCents: number
  /** Positive cents asked by the owner, or none for « as much as it can ». */
  readonly askedCents?: number | null
  /** Positive cents the envelope holds on the expense's account. */
  readonly heldCents: number
}

/**
 * The ledger amount when an envelope pays an expense, or part of it:
 * negative, at most the owner's part and what the envelope holds. A refund
 * gives back (positive), up to the owner's part, whatever it holds.
 */
export function expenseSpendCents({
  amountCents,
  ownCents,
  askedCents,
  heldCents,
}: ExpenseAttach): number {
  if (ownCents === 0 || Math.sign(ownCents) !== Math.sign(amountCents)) {
    throw new BadRequestException('Nothing of this expense is yours to pay')
  }
  const refund = ownCents > 0
  const limit = Math.abs(ownCents)
  const amount = askedCents ?? (refund ? limit : Math.min(limit, heldCents))
  checkAmount(amount, {
    limit,
    held: refund ? null : heldCents,
    over: 'More than your part of the expense',
  })
  return refund ? amount : -amount
}

export interface TransferAttach {
  /** Signed cents of the transfer out (negative). */
  readonly amountCents: number
  /** Positive cents asked by the owner, or none for « as much as it can ». */
  readonly askedCents?: number | null
  /** Positive cents the envelope holds on the transfer's account. */
  readonly heldCents: number
}

/**
 * Positive cents of an envelope's money that follow a transfer out to the
 * other account: at most the transfer and what the envelope holds.
 */
export function transferCarryCents({
  amountCents,
  askedCents,
  heldCents,
}: TransferAttach): number {
  const limit = -amountCents
  const amount = askedCents ?? Math.min(limit, heldCents)
  checkAmount(amount, {
    limit,
    held: heldCents,
    over: 'More than the transfer',
  })
  return amount
}
