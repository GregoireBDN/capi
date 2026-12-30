import type { DatabaseService } from '#/database/database.service'
import { captureWaysTable } from '#/database/schema'
import type { CaptureSource } from '#/database/schema'

type Db = DatabaseService['db']
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Remembers that a way of the phone noted a payment (#1781): once per user
 * and way, whatever came after.
 */
export async function markWay(tx: Tx | Db, source: CaptureSource) {
  await tx.insert(captureWaysTable).values({ source }).onConflictDoNothing()
}

/** The ways that already noted a payment, in the enum's order. */
export async function usedWays(tx: Tx | Db): Promise<CaptureSource[]> {
  const rows = await tx
    .select({ source: captureWaysTable.source })
    .from(captureWaysTable)
    .orderBy(captureWaysTable.source)
  return rows.map((row) => row.source)
}
