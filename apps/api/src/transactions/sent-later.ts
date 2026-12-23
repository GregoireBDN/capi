import type { DatabaseService } from '#/database/database.service'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/** What the row of an entry holds, once checked. */
interface PlacedEntry {
  accountId: string
  bookingDate: string
  amountCents: number
}

/** An entry noted without a connection and sent later (#1293). */
export interface SentLater {
  /** The sender's own key: one row per key and user. */
  key: string
  /** Whether the row waits in « À confirmer ». */
  toConfirm: (tx: Tx, entry: PlacedEntry) => Promise<boolean>
}

/** The columns an entry sent later carries, none for one added online. */
export async function sentLaterColumns(
  tx: Tx,
  later: SentLater | undefined,
  entry: PlacedEntry,
) {
  if (!later) return {}
  return {
    captureSource: 'offline' as const,
    captureKey: later.key,
    toConfirm: await later.toConfirm(tx, entry),
  }
}
