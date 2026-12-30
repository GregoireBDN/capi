import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { AccountSettings } from '#/components/settings'
import { getOidcProviders } from '#/lib/auth'
import { useAuth } from '#/lib/auth-context'

/** Back from Google with its picture, or without (#1580). */
type PhotoOutcome = 'google' | 'erreur'

export const Route = createFileRoute('/_app/_settings/settings/account')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): { photo?: PhotoOutcome } => {
      const photo = search['photo']
      return photo === 'google' || photo === 'erreur' ? { photo } : {}
    },
  ),
  loader: async () => ({ providers: await getOidcProviders() }),
  head: () => ({ meta: [{ title: 'Compte · Capi' }] }),
  component: AccountRoute,
})

function AccountRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { providers } = Route.useLoaderData()
  const { photo } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <AccountSettings
      user={user ?? guardUser}
      google={providers.includes('google')}
      photoOutcome={photo}
      onPhotoOutcomeRead={() => void navigate({ search: {}, replace: true })}
    />
  )
}
