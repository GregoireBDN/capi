import { Outlet, createFileRoute, useRouterState } from '@tanstack/react-router'
import { DefaultPageBack, PageTile } from '#/components/app-shell'
import { settingsIcon, SettingsNav } from '#/components/settings'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'

/**
 * Settings pages (pathless, #261 then #300): the Réglages list
 * (`/settings`), its sections' screens (`/settings/…`), Catégories and
 * Règles. On a phone every page but the list goes back to it by the tile
 * before its title (`PageBack`, #324, #404). On a computer the list stays
 * beside the open screen (#1643, `SettingsNav`), which needs no way back.
 */
export const Route = createFileRoute('/_app/_settings')({
  component: SettingsLayout,
})

function SettingsLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const isList =
    pathname === ROUTES.settings || pathname === `${ROUTES.settings}/`

  // Each screen's icon of the list, on a tile that goes back to it.
  const Icon = settingsIcon(pathname)

  return (
    <DefaultPageBack
      back={
        isList
          ? undefined
          : { label: 'Réglages', to: ROUTES.settings, phoneOnly: true }
      }
      leading={Icon && <PageTile icon={<Icon />} back />}
    >
      <div className="lg:flex lg:items-start lg:gap-8">
        <SettingsNav
          user={user ?? guardUser}
          pathname={pathname}
          className="max-lg:hidden"
        />
        <div className="min-w-0 lg:flex-1 lg:[--page-band-start:0px]">
          <Outlet />
        </div>
      </div>
    </DefaultPageBack>
  )
}
