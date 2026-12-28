import { IMPORT_MAX_BYTES, isStatementFile } from '@capi/shared/import-queue'
import { EMPTY_CHOICES, buildCommitPayload } from '@capi/shared/import-preview'
import type { QueryClient } from '@tanstack/react-query'
import {
  importsControllerCommit,
  importsControllerPreview,
  importsControllerRemove,
} from '#/api'
import type { ImportDetailDto } from '#/api'
import { bankKeys } from '#/components/bank-connections'
import { importKeys, importQuery, unwrap } from './api'
import {
  commitErrorMessage,
  isUnrecognisedFormat,
  uploadErrorMessage,
} from './errors'
import { previewOpened } from './import-run'

/** What reading a first statement gave. */
export type FirstStatement =
  | { read: ImportDetailDto }
  /** No format Capi knows: its columns are named in Relevés. */
  | { unknown: true }

/** Why a file is not sent at all, in words; null when it can be. */
export function statementFileRefusal(file: File): string | null {
  if (!isStatementFile(file)) return 'Choisis un export .csv ou un relevé .pdf.'
  if (file.size > IMPORT_MAX_BYTES) return 'Le fichier dépasse 5 Mo.'
  return null
}

/**
 * The welcome's « Déposer un relevé » (#1536): the file read into a preview,
 * like Relevés' own. Nothing is written but the pending import.
 */
export async function readFirstStatement(
  file: File,
  accountId: string,
): Promise<FirstStatement> {
  try {
    const read = await unwrap(
      importsControllerPreview({
        body: { file, accountId },
        throwOnError: false,
      }),
    )
    return { read }
  } catch (error) {
    if (isUnrecognisedFormat(error)) return { unknown: true }
    throw error
  }
}

/**
 * The preview handed to its own page (`/import/<id>`), with the file kept
 * to change its format there.
 */
export function openInReview(
  queryClient: QueryClient,
  detail: ImportDetailDto,
  file: File,
) {
  queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
  previewOpened(detail.id, file)
}

/**
 * Confirms a preview with nothing to decide (`previewNeedsReview` said so):
 * every new row, each with the category Capi gave it.
 */
export async function confirmFirstStatement(
  queryClient: QueryClient,
  detail: ImportDetailDto,
): Promise<ImportDetailDto> {
  const committed = await unwrap(
    importsControllerCommit({
      path: { id: detail.id },
      body: buildCommitPayload(detail.preview?.rows ?? [], EMPTY_CHOICES),
      throwOnError: false,
    }),
  )
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: importKeys.imports }),
    queryClient.invalidateQueries({ queryKey: importKeys.accounts }),
    queryClient.invalidateQueries({ queryKey: bankKeys.all }),
  ])
  return committed
}

/** « Annuler »: the pending import is dropped, nothing was written. */
export async function cancelFirstStatement(
  queryClient: QueryClient,
  detail: ImportDetailDto,
): Promise<void> {
  await unwrap(
    importsControllerRemove({ path: { id: detail.id }, throwOnError: false }),
  )
  await queryClient.invalidateQueries({ queryKey: importKeys.imports })
}

export { commitErrorMessage, uploadErrorMessage }
