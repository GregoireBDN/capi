import { queryOptions } from '@tanstack/react-query'
import {
  oidcControllerIdentities,
  oidcControllerLink,
  oidcControllerUnlink,
} from '#/api'
import type { OidcProvider } from '#/api/types.gen'
import { unwrap } from '#/lib/queries'

export const identityKeys = { all: ['oidc-identities'] as const }

/** The outside accounts linked to this account (#896). */
export const identitiesQuery = queryOptions({
  queryKey: identityKeys.all,
  queryFn: () => unwrap(oidcControllerIdentities({ throwOnError: false })),
  staleTime: 0,
})

/** Where to send the browser to link; a 403 asks for a fresh session first. */
export const startLink = (provider: OidcProvider) =>
  unwrap(oidcControllerLink({ path: { provider }, throwOnError: false }))

export const unlinkProvider = (provider: OidcProvider) =>
  unwrap(oidcControllerUnlink({ path: { provider }, throwOnError: false }))
