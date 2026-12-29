import { fileDocuments } from '@capi/shared/document-finish'
import type { FinishModules, ToFile } from '@capi/shared/document-finish'
import { fileInVault } from '#/add/queries'
import { afterVault } from '#/documents/queries'
import type { PickedFile } from '#/lib/pick-files'
import { queueItems } from '#/statements/queue'
import { dropGathered } from './shared-files'

/**
 * « Terminer » (#1640): each document goes where it was said, those filed
 * leave the list. `failed` says why one was refused, and its place among
 * those that wait. `several`: « La suite » has more than one step.
 */
export async function fileAll(
  documents: readonly ToFile<PickedFile>[],
  modules: FinishModules,
): Promise<{
  kept: number
  read: number
  several: boolean
  failed?: { error: unknown; at: number }
}> {
  const { items, kept, read, failed } = await fileDocuments(
    documents,
    modules,
    async (file, fields) => {
      await fileInVault(file, fields)
      dropGathered(file)
    },
  )
  // Papers only: they are all done, there is nothing to go on with.
  const several = read.length > 0 && (await queueItems(items))
  for (const file of read) dropGathered(file)
  if (kept.length > 0) void afterVault()
  return { kept: kept.length, read: read.length, several, failed }
}
