import {
  documentErrorMessage as errorMessage,
  vaultLockedReason as lockedReason,
} from '@capi/shared/documents'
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

/** What the API answered, for the shared rules; null without an answer. */
const refusalOf = (error: unknown) =>
  error instanceof ApiRequestError
    ? { status: error.status, apiMessage: error.apiMessage }
    : null

/** The vault closed (423): `Vault locked`, `Data key locked`, `No data key`. */
export const vaultLockedReason = (error: unknown) =>
  lockedReason(refusalOf(error))

export async function afterVaultChanged(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ queryKey: documentKeys.vault })
}

/** French message of a refusal (the API's are English, never shown). */
export const documentErrorMessage = (error: unknown): string =>
  errorMessage(refusalOf(error))
