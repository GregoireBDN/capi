import { queryOptions } from '@tanstack/react-query'
import type { AccessItem, AccessScope } from '@capi/shared/accesses'
import {
  assistantJournalControllerList,
  accessTokensControllerAudit,
  accessTokensControllerCreate,
  accessTokensControllerList,
  accessTokensControllerRename,
  accessTokensControllerRevoke,
  oAuthConsentControllerAudit,
  oAuthConsentControllerGrants,
  oAuthConsentControllerRevokeGrant,
  oAuthControllerMetadata,
  transactionsControllerList,
} from '#/api'
import { dataOf, queryClient } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'

/** Calls shown in an access's panel (#329). */
const AUDIT_LIMIT = 50
const NOT_FOUND = 404

/** The personal keys: Claude on a Mac, a script, the capture key. */
export const accessKeysQuery = queryOptions({
  queryKey: ['access-tokens', 'list'],
  queryFn: () => dataOf(accessTokensControllerList<true>()),
  staleTime: 0,
})

/**
 * The apps connected through the connector; `null` when remote access is
 * off on this server (the API answers 404).
 */
export const connectedAppsQuery = queryOptions({
  queryKey: ['oauth', 'grants'],
  queryFn: async () => {
    try {
      return await dataOf(oAuthConsentControllerGrants<true>())
    } catch (error) {
      if (error instanceof ApiError && error.status === NOT_FOUND) return null
      throw error
    }
  },
  staleTime: 0,
})

/** The connector's address to paste in an assistant: the issuer and `/mcp`. */
export const connectorAddressQuery = queryOptions({
  queryKey: ['oauth', 'metadata'],
  queryFn: async () => {
    const metadata: unknown = await dataOf(oAuthControllerMetadata<true>())
    const issuer = (metadata as { issuer?: unknown } | null)?.issuer
    return typeof issuer === 'string'
      ? `${issuer.replace(/\/+$/, '')}/mcp`
      : null
  },
  staleTime: Infinity,
})

/** The latest calls of one access, the newest first. */
export const accessCallsQuery = (access: Pick<AccessItem, 'kind' | 'id'>) =>
  queryOptions({
    queryKey: ['access-calls', access.kind, access.id],
    queryFn: async () => {
      if (access.kind === 'token')
        return dataOf(
          accessTokensControllerAudit<true>({
            query: { limit: AUDIT_LIMIT, tokenId: access.id },
          }),
        )
      const calls = await dataOf(
        oAuthConsentControllerAudit<true>({ query: { limit: AUDIT_LIMIT } }),
      )
      return calls.filter((call) => call.grantId === access.id)
    },
    staleTime: 0,
  })

const changed = () =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: accessKeysQuery.queryKey }),
    queryClient.invalidateQueries({ queryKey: connectedAppsQuery.queryKey }),
  ])

/** A new key; what it answers holds the key itself, shown once. */
export async function createAccessKey(body: {
  name: string
  scope: AccessScope
  expiresInDays: number | null
}) {
  const created = await dataOf(accessTokensControllerCreate<true>({ body }))
  await changed()
  return created
}

export async function renameAccessKey(id: string, name: string) {
  await accessTokensControllerRename<true>({ path: { id }, body: { name } })
  await changed()
}

/** The key stops working at once, or the app is disconnected. */
export async function endAccess(access: Pick<AccessItem, 'kind' | 'id'>) {
  if (access.kind === 'app')
    await oAuthConsentControllerRevokeGrant<true>({ path: { id: access.id } })
  else await accessTokensControllerRevoke<true>({ path: { id: access.id } })
  await changed()
}

/** Entries read at once: a few weeks of an assistant's work. */
const JOURNAL_LIMIT = 100

/** What the assistants did (#1058), the newest first. */
export const assistantJournalQuery = queryOptions({
  queryKey: ['assistant-journal'],
  queryFn: () =>
    dataOf(
      assistantJournalControllerList<true>({ query: { limit: JOURNAL_LIMIT } }),
    ),
  staleTime: 0,
})

/** The API reads at most this many ids at once. */
const TOUCHED_MAX = 100

/** The operations an entry touched, as they are now: one deleted since is gone. */
export function touchedQuery(ids: readonly string[]) {
  const shown = ids.slice(0, TOUCHED_MAX)
  return queryOptions({
    // Under `transactions`: read again with every change to an operation.
    queryKey: ['transactions', 'journal', shown],
    queryFn: async () =>
      (
        await dataOf(
          transactionsControllerList<true>({
            query: {
              ids: shown.join(','),
              limit: TOUCHED_MAX,
              sort: 'date_desc',
            },
          }),
        )
      ).items,
  })
}
