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
        // The page header's own room above its title (`PageHeader`), and it
        // folds with it (`--fold`, 0 to 1): its title in the same line, the
        // list under the line, scrolling by itself in a low window: never
        // taller than the page's area less its end, or the page's end would
        // push it over that line.
        'sticky top-0 z-10 -mt-5 flex max-h-[calc(100dvh-var(--app-header)-var(--env-strip)-2.5rem)] w-[258px] shrink-0 flex-col pt-5',
        className,
      )}
    >
      <div className="flex min-h-14 shrink-0 translate-y-[calc(var(--fold,0)*-1.875rem)] items-center gap-2">
        <div className="origin-left scale-[calc(1-0.5*var(--fold,0))]">
          <PageTile icon={<SettingsIcon />} />
        </div>
        <p className="origin-left translate-x-[calc(var(--fold,0)*-1.6rem)] scale-[calc(1-0.25*var(--fold,0))] text-2xl font-semibold tracking-tight">
          Réglages
        </p>
      </div>
      <nav
        aria-label="Réglages"
        // In a low window the list scrolls by itself: a thin bar, drawn only
        // under the pointer, never the browser's thick grey one (#1786).
        className="mt-[calc(1rem-var(--fold,0)*2.95rem)] min-h-0 space-y-4 overflow-y-auto pb-6 [scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:var(--border)_transparent]"
      >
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
          'focus-visible:ring-ring/50 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-inset',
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
