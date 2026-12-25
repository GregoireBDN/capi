import { queryOptions } from '@tanstack/react-query'
import {
  authControllerLogin,
  documentsControllerGetVault,
  documentsControllerList,
  documentsControllerLock,
  documentsControllerRemove,
  documentsControllerUnlock,
  documentsControllerUpdate,
} from '#/api'
import type { UpdateDocumentDto } from '#/api/types.gen'
import { withProof } from '#/auth/proof'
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

/** Opens the vault for five minutes: a sign-in of the last five is asked. */
export async function unlockVault() {
  const status = await dataOf(documentsControllerUnlock<true>())
  queryClient.setQueryData(vaultQuery.queryKey, status)
  await queryClient.invalidateQueries({ queryKey: LIST })
}

/** Closes the vault; the list read while it was open is forgotten. */
export async function lockVault() {
  await documentsControllerLock<true>().catch(() => undefined)
  queryClient.removeQueries({ queryKey: LIST })
  await afterVault()
}

/**
 * The password again, as a new sign-in (the API's only proof of who holds
 * the phone): a new session replaces this one and holds the data key. The
 * answer may ask for the second step.
 */
export const signInAgain = (email: string, password: string) =>
  withProof((proof) =>
    authControllerLogin<true>({ body: { email, password, proof } }),
  ).then(({ data }) => data.secondFactor ?? null)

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
