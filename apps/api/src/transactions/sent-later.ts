import type { DatabaseService } from '#/database/database.service'

export { sentEntry } from '#/database/sent-entry'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** What the row of an entry holds, once checked. */
interface PlacedEntry {
  accountId: string
  bookingDate: string
  amountCents: number
}

/** An entry noted without a connection and sent later (#1293). */
export interface SentLater {
  /** Whether the row waits in « Paiements notés ». */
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
    toConfirm: await later.toConfirm(tx, entry),
  }
}
