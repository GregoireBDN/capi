import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { toast } from '#/lib/toast'
import { SecurityPage } from '#/components/security'
import { getOidcProviders } from '#/lib/auth'
import { useAuth } from '#/lib/auth-context'

type GoogleOutcome = 'lie' | 'pris' | 'erreur'

/** Back from Google after « Lier » (#896): one short toast. */
const GOOGLE_TOASTS: Record<GoogleOutcome, () => void> = {
  lie: () => toast.success('Google lié'),
  pris: () => toast.error('Compte Google déjà utilisé'),
  erreur: () => toast.error('Google pas lié, réessayez'),
}

export const Route = createFileRoute('/_app/_settings/settings/security')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): { google?: GoogleOutcome } => {
      const google = search['google']
      return google === 'lie' || google === 'pris' || google === 'erreur'
        ? { google }
        : {}
    },
  ),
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
  const { google } = Route.useSearch()
  const navigate = Route.useNavigate()
  const current = user ?? guardUser
  useEffect(() => {
    if (!google) return
    GOOGLE_TOASTS[google]()
    void navigate({ search: {}, replace: true })
  }, [google, navigate])
  return (
    <SecurityPage
      email={current.email}
      // The admin account never signs in with Google (ADR 0012).
      google={providers.includes('google') && current.role !== 'admin'}
    />
  )
}
