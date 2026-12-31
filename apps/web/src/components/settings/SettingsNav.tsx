import { SETTINGS } from '@capi/shared/settings-list'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'
import { ChevronLeftIcon } from 'lucide-react'
import type { UserDto } from '#/api/types.gen'
import { RAIL_ROW } from '#/components/app-shell'
import { Glyph } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { SETTING_ROUTES } from './settings-icons'
import { useSecurityValue, useSettingBlocks } from './use-settings'

/** The page left for Réglages, as it was (its month, its filters). */
export interface PageBefore {
  to: string
  search?: Record<string, unknown>
}

/** On the setting's screen, or on one of its own (a notification subject). */
const isOpen = (path: string, setting: string) =>
  path === setting || path.startsWith(`${setting}/`)

/**
 * Réglages on a computer: the phone's list (#1643) in the app's own column,
 * in place of the pages, with the way back to them on top. The open screen
 * is then a page like any other: one column, one header, one thing that
 * scrolls (the owner, 2026-12-30: a list beside the screen, each scrolling,
 * felt broken with the header). `/settings` itself shows Compte.
 */
export function SettingsNav({
  user,
  pathname,
  back,
}: {
  user: Pick<UserDto, 'role'>
  pathname: string
  /** The page the user came from. */
  back: PageBefore
}) {
  const blocks = useSettingBlocks(user)
  const waiting = useSecurityValue()?.warn
  const path = pathname.replace(/\/$/, '')
  const accountOpen =
    path === ROUTES.settings ||
    path === ROUTES.settingsAccount ||
    path === ROUTES.settingsDanger
  return (
    <SidebarContent>
      <SidebarGroup className="py-1 group-data-[collapsible=icon]:py-1.5">
        <SidebarGroupContent className="space-y-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                tooltip="Quitter les Réglages"
                className={RAIL_ROW}
              >
                <Link
                  to={back.to}
                  search={back.search}
                  aria-label="Quitter les Réglages"
                >
                  <ChevronLeftIcon />
                  <span className="text-base font-semibold">Réglages</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          <nav aria-label="Réglages" className="space-y-2">
            <SidebarMenu>
              <NavRow
                to={ROUTES.settingsAccount}
                glyph="user"
                label="Compte"
                current={accountOpen}
              />
            </SidebarMenu>
            {blocks.map(({ label, items }) => (
              <SidebarMenu key={label} aria-label={label} className="gap-0.5">
                {items.map((id) => (
                  <NavRow
                    key={id}
                    to={SETTING_ROUTES[id]}
                    glyph={SETTINGS[id].glyph}
                    label={SETTINGS[id].label}
                    current={isOpen(path, SETTING_ROUTES[id])}
                    waiting={id === 'security' && waiting}
                  />
                ))}
              </SidebarMenu>
            ))}
          </nav>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
  )
}

function NavRow({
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
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={current}
        tooltip={label}
        className={RAIL_ROW}
      >
        <Link to={to} aria-current={current ? 'page' : undefined}>
          <Glyph
            name={glyph}
            className={cn('shrink-0', !current && 'text-muted-foreground')}
          />
          <span>{label}</span>
          {waiting && (
            <>
              {' '}
              <span
                role="img"
                aria-label="1 chose à faire"
                className="bg-chart-4 ml-auto size-[9px] shrink-0 rounded-full"
              />
            </>
          )}
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
