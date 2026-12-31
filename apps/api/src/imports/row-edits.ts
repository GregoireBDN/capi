import { BadRequestException } from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import type { RowEditor } from '#/common/hooks/after-import'
import { receivablesTable, transactionsTable } from '#/database/schema'
import type { PreviewRow } from '#/imports/preview/preview.types'
import { indexByRow } from './commit-writes'
import type { ImportRowEditDto, RepaidRowDto } from './dto/row-edit.dto'
import type { Tx } from './import-detail'

/** The transactions the commit just wrote, by row index. */
async function writtenByRow(
  tx: Tx,
  importId: string,
  rows: PreviewRow[],
): Promise<Map<number, string>> {
  const indexes = new Map(rows.map((row) => [row.dedupeHash, row.index]))
  if (indexes.size === 0) return new Map()
  const written = await tx
    .select({
      id: transactionsTable.id,
      dedupeHash: transactionsTable.dedupeHash,
    })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.importId, importId),
        inArray(transactionsTable.dedupeHash, [...indexes.keys()]),
      ),
    )
  return new Map(written.map((t) => [indexes.get(t.dedupeHash)!, t.id]))
}

/** The shares of the same file a row repays, now that they have an id. */
async function repaidItems(
  tx: Tx,
  repaid: RepaidRowDto[],
  written: Map<number, string>,
) {
  const items: { receivableId: string; amountCents: number }[] = []
  for (const { rowIndex, contactId, amountCents } of repaid) {
    const transactionId = written.get(rowIndex)
    const [share] = transactionId
      ? await tx
          .select({ id: receivablesTable.id })
          .from(receivablesTable)
          .where(
            and(
              eq(receivablesTable.transactionId, transactionId),
              eq(receivablesTable.contactId, contactId),
            ),
          )
      : []
    if (!share) {
      throw new BadRequestException(
        `rowEdits: row ${rowIndex} is not shared with this person`,
      )
    }
    items.push({ receivableId: share.id, amountCents })
  }
  return items
}

/**
 * What the owner said of the rows in the preview (#1833), applied to the
 * transactions the commit just wrote through the transaction editor's own
 * rules, on the commit's transaction: a refusal writes no row at all. Every
 * share comes before every repayment, so a transfer may repay an expense of
 * the same file whatever their order. Rows left out, or stored by another
 * import since the preview, are skipped.
 */
export async function applyRowEdits(
  tx: Tx,
  {
    importId,
    rows,
    edits,
    edit,
  }: {
    importId: string
    rows: PreviewRow[]
    edits: ImportRowEditDto[]
    edit: RowEditor
  },
): Promise<void> {
  const byRow = indexByRow(edits, rows.length, 'rowEdits')
  const written = await writtenByRow(
    tx,
    importId,
    [...byRow.keys()].map((index) => rows[index]),
  )
  const kept = edits.flatMap((entry) => {
    const id = written.get(entry.rowIndex)
    return id ? [{ ...entry, id }] : []
  })
  for (const { id, ...said } of kept) {
    const { changes, shares, recurringCadence, prepaidTermMonths } = said
    await edit(tx, id, {
      changes,
      shares,
      recurringCadence,
      prepaidTermMonths,
    })
  }
  for (const { id, repays = [], repaysRows = [] } of kept) {
    const items = [...repays, ...(await repaidItems(tx, repaysRows, written))]
    if (items.length > 0) {
      await edit(tx, id, { repayments: { link: { items } } })
    }
  }
}
