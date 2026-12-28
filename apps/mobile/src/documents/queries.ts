import { queryOptions } from '@tanstack/react-query'
import {
  documentsControllerGetVault,
  documentsControllerList,
  documentsControllerLock,
  documentsControllerRemove,
  documentsControllerUnlock,
  documentsControllerUpdate,
} from '#/api'
import type { UpdateDocumentDto, VaultStatusDto } from '#/api/types.gen'
import { ORIGIN, jar } from '#/lib/api-client'
import { dataOf, queryClient } from '#/lib/queries'

const VAULT = ['vault'] as const
const LIST = ['vault', 'documents'] as const

export const vaultQuery = queryOptions({
  queryKey: VAULT,
  queryFn: () => dataOf(documentsControllerGetVault<true>()),
})

/** The documents, while the vault is open (423 otherwise). */
export const documentsQuery = queryOptions({
  queryKey: LIST,
  queryFn: () => dataOf(documentsControllerList<true>()),
  retry: false,
})

/** The vault's state and its list read again. */
export const afterVault = () =>
  queryClient.invalidateQueries({ queryKey: VAULT })

/** Asks the vault to open for five minutes: a sign-in of the last five is needed. */
export const askVaultOpen = () => dataOf(documentsControllerUnlock<true>())

/** The page swaps the scan for what the open vault holds. */
export async function showVault(status: VaultStatusDto) {
  queryClient.setQueryData(vaultQuery.queryKey, status)
  await queryClient.invalidateQueries({ queryKey: LIST })
}

/** Opens the vault and shows it at once. */
export const unlockVault = async () => showVault(await askVaultOpen())

/** Closes the vault; the list read while it was open is forgotten. */
export async function lockVault() {
  await documentsControllerLock<true>().catch(() => undefined)
  queryClient.removeQueries({ queryKey: LIST })
  await afterVault()
}

export async function updateDocument(id: string, body: UpdateDocumentDto) {
  await dataOf(documentsControllerUpdate<true>({ path: { id }, body }))
  await afterVault()
}

export async function removeDocument(id: string) {
  await dataOf(documentsControllerRemove<true>({ path: { id } }))
  await afterVault()
}

/**
 * Where a document's file is read, and the session's cookies for it: the
 * file never leaves the API's answer for the phone's storage.
 */
export const documentSource = (id: string) => ({
  uri: `${ORIGIN}/api/documents/${id}/file`,
  headers: jar ? { cookie: jar.header() } : undefined,
})
