import { createFileRoute } from '@tanstack/react-router'
import { DefaultPageBack, PageTile } from '#/components/app-shell'
import {
  AccountSettings,
  settingsIcon,
  SettingsPage,
} from '#/components/settings'
import { getOidcProviders } from '#/lib/auth'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/')({
  loader: async () => ({ providers: await getOidcProviders() }),
  head: () => ({ meta: [{ title: 'Réglages · Capi' }] }),
  component: SettingsRoute,
})

/**
 * Réglages: the list on a phone. On a computer the list is the app's
 * column (`SettingsNav`), so Compte, its first one, shows here.
 */
function SettingsRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { providers } = Route.useLoaderData()
  const Icon = settingsIcon(ROUTES.settingsAccount)
  return (
    <>
      <div className="md:hidden">
        <SettingsPage user={user ?? guardUser} />
      </div>
      <div className="max-md:hidden">
        {/* The same title line as every settings screen. */}
        <DefaultPageBack
          back={{
            label: 'Réglages',
            to: ROUTES.settings,
            onComputer: Icon && <PageTile icon={<Icon />} />,
          }}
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
