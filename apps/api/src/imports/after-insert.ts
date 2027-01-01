import type { AfterImportHooks } from '#/common/hooks/after-import'
import type { ImportPreviewData } from '#/imports/preview/preview.types'
import { linkMatchingTransfers } from '#/transactions'
import { flagYearlyFees } from './commit-writes'
import type { CommitImportDto } from './dto/commit-import.dto'
import type { Tx } from './import-detail'
import { applyRowEdits } from './row-edits'

/** What a commit just wrote. */
interface Written {
  id: string
  dto: CommitImportDto
  preview: ImportPreviewData
  insertedIds: string[]
}

/** What other domains do of it; absent in the specs that do without. */
interface Others {
  hooks?: AfterImportHooks
}

/**
 * Links transfers, flags yearly fees and applies what the owner said of the
 * rows, on the commit's transaction.
 */
export async function afterInsert(
  tx: Tx,
  { id, dto, preview, insertedIds }: Written,
  { hooks }: Others,
): Promise<void> {
  // The other side of a transfer between two cash accounts (#296).
  await linkMatchingTransfers(tx, insertedIds)
  await flagYearlyFees(tx, insertedIds)
  // After the matching, so a link the owner chose stands (#1833).
  if (dto.rowEdits && dto.rowEdits.length > 0) {
    if (!hooks) throw new Error('No transaction editor registered')
    await applyRowEdits(tx, {
      importId: id,
      rows: preview.rows,
      edits: dto.rowEdits,
      edit: hooks.rowEditor,
    })
  }
}
