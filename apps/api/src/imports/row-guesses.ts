import { rowRepayments } from '#/owed'
import type { ImportPreviewData } from '#/imports/preview/preview.types'
import { rowSubscriptions } from '#/recurring'
import type { RowGuessDto } from './dto/row-guess.dto'
import type { Executor } from './import-detail'

/**
 * What Capi thinks the new rows of a pending import are (#1833), by row
 * index: a repayment from a contact, else a subscription. Read each time
 * the preview is, so an answer given elsewhere since is taken into account.
 * A row that replaces a payment already in Capi is not asked about.
 */
export async function rowGuesses(
  db: Executor,
  { accountId, preview }: { accountId: string; preview: ImportPreviewData },
): Promise<Map<number, RowGuessDto>> {
  const rows = preview.rows.filter(
    (row) => row.status === 'new' && !row.manualMatch,
  )
  const [repayments, subscriptions] = await Promise.all([
    rowRepayments(db, rows),
    rowSubscriptions(db, accountId, rows),
  ])
  return new Map(
    rows.flatMap(({ index }) => {
      const repayment = repayments.get(index) ?? null
      const subscription = repayment ? null : (subscriptions.get(index) ?? null)
      return repayment || subscription
        ? [[index, { repayment, subscription }] as const]
        : []
    }),
  )
}
