import { createFileRoute } from '@tanstack/react-router'
import { DefaultPageBack } from '#/components/app-shell'
import { AccountSettings, SettingsPage } from '#/components/settings'
import { getOidcProviders } from '#/lib/auth'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/')({
  loader: async () => ({ providers: await getOidcProviders() }),
  head: () => ({ meta: [{ title: 'Réglages · Capi' }] }),
  component: SettingsRoute,
})

/**
 * Réglages: the list on a phone. On a computer the list is beside every
 * settings screen (`SettingsNav`), so Compte, its first one, shows here.
 */
function SettingsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { providers } = Route.useLoaderData()
  return (
    <>
      <div className="lg:hidden">
        <SettingsPage user={user ?? guardUser} />
      </div>
      <div className="max-lg:hidden">
        {/* The same title line as every screen beside the list. */}
        <DefaultPageBack
          back={{ label: 'Réglages', to: ROUTES.settings, phoneOnly: true }}
        >
          <AccountSettings
            user={user ?? guardUser}
            google={providers.includes('google')}
          />
        </DefaultPageBack>
      </div>
    </>
  )
}
