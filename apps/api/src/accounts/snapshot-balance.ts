import type { SnapshotSource } from '#/database/schema/domain-enums'

/** Whether a balance is an estimated month end (#939). */
export interface EstimatedFlag {
  /** True when the balance is an estimated month end; absent otherwise. */
  balanceEstimated?: boolean
}

/** An investment account's balance: its latest value as is. */
export function snapshotBalance(snapshot: {
  date: string
  valueCents: number
  source: SnapshotSource
}): { balanceCents: number; balanceDate: string } & EstimatedFlag {
  return {
    balanceCents: snapshot.valueCents,
    balanceDate: snapshot.date,
    // A month end with no statement (#939).
    ...(snapshot.source === 'estimated' && { balanceEstimated: true }),
  }
}
