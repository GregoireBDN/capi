import type { CSSProperties } from 'react'
import { SETTINGS } from '@capi/shared/settings-list'
import type { SettingBlock } from '@capi/shared/settings-list'
import type { GlyphName } from '@capi/shared/phosphor.gen'
import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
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

/** Folded, the icons scroll too in a very low window. */
const LIST =
  '[container-type:size] group-data-[collapsible=icon]:overflow-y-auto'

/** 44px; lower under a mouse when the window is (`rowHeight`). */
const ROW =
  'pointer-fine:h-(--setting-row) pointer-fine:group-data-[collapsible=icon]:h-(--setting-row)!'

/**
 * The whole list fits the window: its rows share the height left, between
 * 30 and 44px (the owner, 2026-12-31: a list a little too tall for the
 * screen scrolled by a few pixels). Lower still, it scrolls.
 */
function rowHeight(blocks: readonly SettingBlock[]): CSSProperties {
  const rows = blocks.reduce((sum, { items }) => sum + items.length, 1)
  // In rem: the room above and below, between blocks, between their rows.
  const gaps = 0.5 + blocks.length * 0.5 + (rows - 1 - blocks.length) * 0.125
  return {
    '--setting-row': `clamp(1.36rem, (100cqh - ${gaps}rem) / ${rows}, 2rem)`,
  } as CSSProperties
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
    <>
      {/* Out of what scrolls: the way back is always there. */}
      <SidebarHeader className="py-1 group-data-[collapsible=icon]:py-1.5">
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
      </SidebarHeader>
      <SidebarContent className={LIST} style={rowHeight(blocks)}>
        <SidebarGroup className="py-1">
          <SidebarGroupContent>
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
    </>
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
        className={cn(RAIL_ROW, ROW)}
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
