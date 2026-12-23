import { and, eq, isNull, lt } from 'drizzle-orm'
import { DAY_MS } from '#/common/durations'
import { importsTable, type SelectImport } from '#/database/schema'
import type {
  ImportPreviewData,
  PreviewCounts,
} from '#/imports/preview/preview.types'
import type { Tx } from './import-detail'

/** Pending previews older than this are discarded when the next one is made. */
export const PENDING_PREVIEW_TTL_MS = DAY_MS

const FILE_NAME_MAX = 255

/** What an import is, before its rows. */
type PendingImport = Pick<
  SelectImport,
  | 'accountId'
  | 'source'
  | 'profileId'
  | 'fileName'
  | 'fileHash'
  | 'periodStart'
  | 'periodEnd'
>

/** Stores a preview as a pending import: nothing else is written. */
export async function storePending(
  tx: Tx,
  pending: PendingImport,
  { preview, counts }: { preview: ImportPreviewData; counts: PreviewCounts },
): Promise<SelectImport> {
  await discardStalePreviews(tx)
  const [created] = await tx
    .insert(importsTable)
    .values({
      ...pending,
      fileName: cleanFileName(pending.fileName),
      rowCount: counts.rows,
      newCount: counts.new,
      duplicateCount: counts.duplicates,
      conflictCount: counts.conflicts,
      issueCount: counts.issues,
      preview,
    })
    .returning()
  return created
}

/**
 * Drops what the account's bank connection read and nobody confirmed
 * (#1313): the next read covers the same days.
 */
export async function discardConnectionPreviews(
  tx: Tx,
  accountId: string,
): Promise<void> {
  await tx
    .delete(importsTable)
    .where(
      and(
        eq(importsTable.accountId, accountId),
        eq(importsTable.source, 'bank_connection'),
        isNull(importsTable.committedAt),
      ),
    )
}

/** Lazy clean-up: pending previews nobody committed within the TTL. */
async function discardStalePreviews(tx: Tx): Promise<void> {
  await tx
    .delete(importsTable)
    .where(
      and(
        isNull(importsTable.committedAt),
        lt(
          importsTable.createdAt,
          new Date(Date.now() - PENDING_PREVIEW_TTL_MS),
        ),
      ),
    )
}

/** Base name only (browsers may send a path), bounded to the column size. */
function cleanFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop()?.trim() ?? ''
  return (base === '' ? 'upload.csv' : base).slice(0, FILE_NAME_MAX)
}
