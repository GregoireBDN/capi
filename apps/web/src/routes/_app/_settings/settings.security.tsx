import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { toast } from 'sonner'
import type { OidcProvider } from '#/api/types.gen'
import { OIDC_BRANDS } from '#/components/auth/oidc-brands'
import { SecurityPage } from '#/components/security/SecurityPage'
import { getOidcProviders } from '#/lib/auth'
import { useAuth } from '#/lib/auth-context'

type LinkOutcome = 'lie' | 'pris' | 'erreur'
type SecuritySearch = Partial<Record<OidcProvider, LinkOutcome>>

/** Back from Google or Apple after « Lier » (#896, #897): one short toast. */
function linkToast(provider: OidcProvider, outcome: LinkOutcome): void {
  const name = OIDC_BRANDS[provider].name
  if (outcome === 'lie') toast.success(`${name} lié`)
  else if (outcome === 'pris')
    toast.error(`Ce compte ${name} est déjà lié à un autre compte`)
  else toast.error(`${name} n’a pas été lié. Réessayez.`)
}

export const Route = createFileRoute('/_app/_settings/settings/security')({
  validateSearch: (search: Record<string, unknown>): SecuritySearch => {
    const found: SecuritySearch = {}
    for (const provider of Object.keys(OIDC_BRANDS) as OidcProvider[]) {
      const outcome = search[provider]
      if (outcome === 'lie' || outcome === 'pris' || outcome === 'erreur')
        found[provider] = outcome
    }
    return found
  },
  loader: async () => ({ providers: await getOidcProviders() }),
  head: () => ({ meta: [{ title: 'Sécurité · Capi' }] }),
  component: SecurityRoute,
})

/**
 * Sécurité (#300, simplified 2026-12-06): how the owner signs in, their
 * data's recovery key and where they are signed in, one line each.
 */
function SecurityRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { providers } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const current = user ?? guardUser
  const back = (Object.keys(search) as OidcProvider[]).find((id) => search[id])
  const outcome = back ? search[back] : undefined
  useEffect(() => {
    if (!back || !outcome) return
    linkToast(back, outcome)
    void navigate({ search: {}, replace: true })
  }, [back, outcome, navigate])
  return (
    <SecurityPage
      email={current.email}
      // The admin account never signs in with an outside account (ADR 0012).
      providers={current.role === 'admin' ? [] : providers}
    />
  )
}
