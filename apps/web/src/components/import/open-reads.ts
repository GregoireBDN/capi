import type { SyncAfter } from '@capi/shared/sync-all'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { ImportDetailDto } from '#/api'
import { ROUTES } from '#/lib/routes'
import { importQuery } from './api'
import { previewOpened, setReads, startSync } from './import-run'

/** Opens a statement's own page; `file`: the file just dropped (#433). */
export function useOpenPreview() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  return (detail: ImportDetailDto, file?: File) => {
    previewOpened(detail.id, file)
    queryClient.setQueryData(importQuery(detail.id).queryKey, detail)
    void navigate({ to: ROUTES.importReview, params: { importId: detail.id } })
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
