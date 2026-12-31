import { Link, useRouterState } from '@tanstack/react-router'
import { SettingsIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { CHROME_DISC } from '#/components/app-shell'
import { ROUTES } from '#/lib/routes'
import { isSettingsPage } from './nav-items'

/**
 * A phone's way to Réglages, beside the eye on every page (the owner,
 * 2026-12-31: « en haut à droite, tout le temps »), in blue on the settings
 * pages. A computer has it at the foot of the sidebar.
 */
export function SettingsKey() {
  const here = useRouterState({
    select: (state) => isSettingsPage(state.location.pathname),
  })
  return (
    <Link
      to={ROUTES.settings}
      data-head-key="settings"
      aria-label="Réglages"
      title="Réglages"
      className={cn(
        CHROME_DISC,
        'focus-visible:ring-ring/50 grid shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] md:hidden [&_svg]:size-[20px]',
        here && 'text-primary',
      )}
    >
      <SettingsIcon aria-hidden />
    </Link>
  )
}
