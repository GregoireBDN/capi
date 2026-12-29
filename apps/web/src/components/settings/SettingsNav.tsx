import { SETTINGS } from '@capi/shared/settings-list'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { SettingsIcon } from 'lucide-react'
import type { UserDto } from '#/api/types.gen'
import { PageTile } from '#/components/app-shell'
import { Glyph } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { SETTING_ROUTES } from './settings-icons'
import { useSecurityValue, useSettingBlocks } from './use-settings'

/** On the setting's screen, or on one of its own (a notification subject). */
const isOpen = (path: string, setting: string) =>
  path === setting || path.startsWith(`${setting}/`)

/**
 * Réglages on a computer (#1643): the same list as the phone's page, beside
 * the open screen, so going from one setting to another is one click. It
 * stays in sight while the screen scrolls. `/settings` itself shows Compte.
 */
export function SettingsNav({
  user,
  pathname,
  className,
}: {
  user: Pick<UserDto, 'role'>
  pathname: string
  className?: string
}) {
  const blocks = useSettingBlocks(user)
  const waiting = useSecurityValue()?.warn
  const path = pathname.replace(/\/$/, '')
  const accountOpen =
    path === ROUTES.settings ||
    path === ROUTES.settingsAccount ||
    path === ROUTES.settingsDanger
  return (
    <aside
      className={cn(
        // The page header's own room above its title (`PageHeader`).
        'sticky top-0 -mt-5 max-h-dvh w-[258px] shrink-0 overflow-y-auto pt-5 pb-6',
        className,
      )}
    >
      <div className="mb-4 flex min-h-14 items-center gap-2">
        <PageTile icon={<SettingsIcon />} />
        <p className="text-2xl font-semibold tracking-tight">Réglages</p>
      </div>
      <nav aria-label="Réglages" className="space-y-4">
        <ul>
          <NavLink
            to={ROUTES.settingsAccount}
            glyph="user"
            label="Compte"
            current={accountOpen}
          />
        </ul>
        {blocks.map(({ label, items }) => (
          <ul key={label} aria-label={label} className="space-y-0.5">
            {items.map((id) => (
              <NavLink
                key={id}
                to={SETTING_ROUTES[id]}
                glyph={SETTINGS[id].glyph}
                label={SETTINGS[id].label}
                current={isOpen(path, SETTING_ROUTES[id])}
                waiting={id === 'security' && waiting}
              />
            ))}
          </ul>
        ))}
      </nav>
    </aside>
  )
}

function NavLink({
  to,
  glyph,
  label,
  current,
  waiting = false,
}: {
  to: LinkProps['to']
  glyph: GlyphName
  label: string
  current: boolean
  /** Something is to do there. */
  waiting?: boolean
}) {
  return (
    <li>
      <Link
        to={to}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'focus-visible:ring-ring/50 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm no-underline outline-none focus-visible:ring-[3px]',
          current
            ? 'bg-primary/12 text-primary font-semibold'
            : 'text-foreground hover:bg-primary/6',
        )}
      >
        <Glyph
          name={glyph}
          className={cn(
            'size-[20px] shrink-0',
            !current && 'text-muted-foreground',
          )}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {waiting && (
          <>
            {' '}
            <span
              role="img"
              aria-label="1 chose à faire"
              className="bg-chart-4 size-[9px] shrink-0 rounded-full"
            />
          </>
        )}
      </Link>
    </li>
  )
}
