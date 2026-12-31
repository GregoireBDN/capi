import type { SyncAfter } from '@capi/shared/sync-all'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ImportDetailDto } from '#/api'
import { ROUTES } from '#/lib/routes'
import { importQuery } from './api'
import { previewOpened, setReads, startSync } from './import-run'

/**
 * Opens a statement's own page, just read or read before (its id); `file`:
 * the file just dropped (#433).
 */
export function useOpenPreview() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (read: ImportDetailDto | string, file?: File) => {
    const importId = typeof read === 'string' ? read : read.id
    previewOpened(importId, file)
    if (typeof read !== 'string')
      queryClient.setQueryData(importQuery(importId).queryKey, read)
    void navigate({ to: ROUTES.importReview, params: { importId } })
  }
}

/** What a bank had: the first account's page, the others after it. */
export function useOpenReads() {
  const openPreview = useOpenPreview()
  return ([first, ...others]: ImportDetailDto[]) => {
    setReads(others)
    openPreview(first)
  }
}

/**
 * A read of everything connected (the dashboard's « Importer », #1478), in
 * steps: each statement to confirm on its page, then what had nothing new
 * and how the placements moved.
 */
export function useOpenSync() {
  const navigate = useNavigate()
  const openPreview = useOpenPreview()
  return (reads: ImportDetailDto[], after: SyncAfter) => {
    startSync(reads, after)
    if (reads.length > 0) return openPreview(reads[0])
    void navigate({ to: ROUTES.importSummary })
  }
}

/**
 * The statements read before, to go on with: asked again, and those
 * confirmed or thrown away meanwhile left out.
 */
export function useReadStatements() {
  const queryClient = useQueryClient()
  return async (ids: readonly string[]): Promise<ImportDetailDto[]> => {
    const details = await Promise.all(
      ids.map((id) =>
        queryClient.fetchQuery({ ...importQuery(id), staleTime: 0 }),
      ),
    )
    return details.filter((detail) => detail.status === 'pending')
  }
}
