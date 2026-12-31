import { Outlet, createFileRoute, useRouterState } from '@tanstack/react-router'
import { DefaultPageBack, PageTile } from '#/components/app-shell'
import { settingsIcon } from '#/components/settings'
import { ROUTES } from '#/lib/routes'

/**
 * Settings pages (pathless, #261 then #300): the Réglages list
 * (`/settings`), its sections' screens (`/settings/…`), Catégories and
 * Règles. On a phone every page but the list goes back to it by the tile
 * before its title (`PageBack`, #324, #404). On a computer the list is
 * the app's column (`SettingsNav`, in `AppSidebar`), so the screen is a page
 * like any other and its tile leads nowhere.
 */
export const Route = createFileRoute('/_app/_settings')({
  component: SettingsLayout,
})

function SettingsLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isList =
    pathname === ROUTES.settings || pathname === `${ROUTES.settings}/`

  // Each screen's icon of the list, on a tile that goes back to it.
  const Icon = settingsIcon(pathname)

  return (
    <DefaultPageBack
      back={
        isList
          ? undefined
          : {
              label: 'Réglages',
              to: ROUTES.settings,
              onComputer: Icon && <PageTile icon={<Icon />} />,
            }
      }
      leading={Icon && <PageTile icon={<Icon />} back />}
    >
      <Outlet />
    </DefaultPageBack>
  )
}
