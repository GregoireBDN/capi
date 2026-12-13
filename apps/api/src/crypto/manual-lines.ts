import { and, eq } from 'drizzle-orm'
import { cryptoHoldingsTable } from '#/database/schema'
import { toUnits } from './cost-basis'
import type { Executor } from './cost-basis.service'

/**
 * The lines a manual crypto account types by hand, and what an edit of
 * them says about a purchase (#373) (#973: split out of
 * `crypto.service.ts`).
 */

const h = cryptoHoldingsTable

/** One asset of a manual account: units held and typed invested sum. */
export interface ManualLine {
  units: bigint
  invested: number | null
  symbol: string
}

/** A manual account's lines per asset: quantity and typed invested sum. */
export async function manualLines(executor: Executor, accountId: string) {
  const rows = await executor
    .select({
      assetId: h.assetId,
      symbol: h.symbol,
      quantity: h.quantity,
      investedCents: h.investedCents,
    })
    .from(h)
    .where(and(eq(h.accountId, accountId), eq(h.origin, 'manual')))
  const byAsset = new Map<
    string,
    { units: bigint; invested: number | null; symbol: string }
  >()
  for (const row of rows) {
    const known = byAsset.get(row.assetId) ?? {
      units: 0n,
      invested: 0,
      symbol: row.symbol,
    }
    known.units += toUnits(row.quantity)
    known.invested =
      known.invested === null || row.investedCents === null
        ? null
        : known.invested + row.investedCents
    byAsset.set(row.assetId, known)
  }
  return byAsset
}

/**
 * The euros an edit says were paid per asset: where the quantity rose and
 * the typed invested sum did not fall, the difference.
 */
export function boughtAnswers(
  before: ReadonlyMap<string, ManualLine>,
  after: ReadonlyMap<string, ManualLine>,
): Map<string, number> {
  const answers = new Map<string, number>()
  for (const [assetId, line] of after) {
    const was = before.get(assetId) ?? {
      units: 0n,
      invested: 0,
      symbol: line.symbol,
    }
    if (
      line.units > was.units &&
      line.invested !== null &&
      was.invested !== null &&
      line.invested >= was.invested
    ) {
      answers.set(assetId, line.invested - was.invested)
    }
  }
  return answers
}
