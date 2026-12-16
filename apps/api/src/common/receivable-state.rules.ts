/**
 * The state of a share of money owed (#437), computed from its amounts and
 * never stored. Pure, shared by owed and by the transactions that show their
 * shares (#1150).
 */

export const RECEIVABLE_STATES = ['open', 'repaid', 'forgiven'] as const
/** « à rembourser », « remboursé », « abandonné »: computed, never stored. */
export type ReceivableState = (typeof RECEIVABLE_STATES)[number]

export type Settled = {
  readonly amountCents: number
  readonly repaidCents: number
  readonly forgivenCents: number
}

/**
 * `open` while something is left to claim; once nothing is, `forgiven` if
 * some was let go, else `repaid` (#437).
 */
export function receivableState(row: Settled): ReceivableState {
  if (leftCents(row) > 0) return 'open'
  return row.forgivenCents > 0 ? 'forgiven' : 'repaid'
}

/** What is still owed: the share minus what was repaid and let go. */
export function leftCents(row: Settled): number {
  return Math.max(0, row.amountCents - row.repaidCents - row.forgivenCents)
}
