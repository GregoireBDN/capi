import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  documentsControllerFile,
  documentsControllerGetVault,
  documentsControllerList,
  documentsControllerLock,
  documentsControllerRemove,
  documentsControllerUnlink,
  documentsControllerUnlock,
  documentsControllerUpdate,
} from '#/api/sdk.gen'
import type { FileDocumentBodyDto, UpdateDocumentDto } from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const documentKeys = {
  vault: ['vault'] as const,
  list: ['vault', 'documents'] as const,
}

export const vaultQuery = queryOptions({
  queryKey: documentKeys.vault,
  queryFn: () => unwrap(documentsControllerGetVault({ throwOnError: false })),
})

/** The documents, while the vault is open (423 otherwise). */
export const documentsQuery = queryOptions({
  queryKey: documentKeys.list,
  queryFn: () => unwrap(documentsControllerList({ throwOnError: false })),
  retry: false,
})

export const unlockVault = () =>
  unwrap(documentsControllerUnlock({ throwOnError: false }))

export const lockVault = () =>
  unwrap(documentsControllerLock({ throwOnError: false }))

export const fileDocument = (body: FileDocumentBodyDto) =>
  unwrap(documentsControllerFile({ body, throwOnError: false }))

export const updateDocument = (id: string, body: UpdateDocumentDto) =>
  unwrap(documentsControllerUpdate({ path: { id }, body, throwOnError: false }))

export const removeDocument = (id: string) =>
  unwrap(documentsControllerRemove({ path: { id }, throwOnError: false }))

/** Takes a cancellation proof off its subscription; it stays in the vault (#948). */
export const unlinkDocument = (id: string) =>
  unwrap(documentsControllerUnlink({ path: { id }, throwOnError: false }))

/** The PDF, opened by the browser (same origin: the session cookie goes). */
export const documentFileUrl = (id: string) => `/api/documents/${id}/file`

/** The vault closed (423): `Vault locked`, `Data key locked`, `No data key`. */
export function vaultLockedReason(
  error: unknown,
): 'vault' | 'key' | 'no-key' | null {
  if (!(error instanceof ApiRequestError) || error.status !== 423) return null
  const message = error.apiMessage ?? ''
  if (message.includes('Data key locked')) return 'key'
  if (message.includes('No data key')) return 'no-key'
  return 'vault'
}

export async function afterVaultChanged(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ queryKey: documentKeys.vault })
}

/** French message of a refusal (the API's are English, never shown). */
export function documentErrorMessage(error: unknown): string {
  const reason = vaultLockedReason(error)
  if (reason === 'vault') return 'Le coffre s’est refermé.'
  if (reason) return 'Ouvrez d’abord le coffre (Documents).'
  if (error instanceof ApiRequestError) {
    const message = error.apiMessage ?? ''
    if (message.includes('Not a PDF or a photo'))
      return 'Ce fichier n’est ni un PDF ni une photo.'
    if (message.includes('Not a PDF')) return 'Ce fichier n’est pas un PDF.'
    if (message.includes('Vault full')) return 'Le coffre est plein (1 Go).'
    if (error.status === 413) return 'Ce fichier dépasse 10 Mo.'
  }
  return 'Action impossible. Réessayez.'
}
