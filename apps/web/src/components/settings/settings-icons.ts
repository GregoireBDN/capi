import {
  BellIcon,
  BlocksIcon,
  CarFrontIcon,
  DatabaseIcon,
  DownloadIcon,
  EyeIcon,
  ListFilterIcon,
  ShieldCheckIcon,
  SunMoonIcon,
  TagsIcon,
  UserIcon,
  UsersIcon,
  UsersRoundIcon,
  ZapIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ROUTES } from '#/lib/routes'

/**
 * Each settings screen's icon, one source for its row of the Réglages list
 * and the tile before its title (the owner, 2026-12-24: every page has its
 * icon).
 */
export const SETTINGS_ICONS = {
  [ROUTES.settingsAccount]: UserIcon,
  [ROUTES.settingsSecurity]: ShieldCheckIcon,
  [ROUTES.settingsNotifications]: BellIcon,
  [ROUTES.settingsAppearance]: SunMoonIcon,
  [ROUTES.settingsModules]: BlocksIcon,
  [ROUTES.settingsCapture]: ZapIcon,
  [ROUTES.categories]: TagsIcon,
  [ROUTES.rules]: ListFilterIcon,
  [ROUTES.settingsContacts]: UsersIcon,
  [ROUTES.settingsCars]: CarFrontIcon,
  [ROUTES.settingsUsers]: UsersRoundIcon,
  [ROUTES.settingsInstall]: DownloadIcon,
  [ROUTES.settingsData]: DatabaseIcon,
  [ROUTES.settingsPrivacy]: EyeIcon,
} as const satisfies Record<string, LucideIcon>

/** The icon of the settings screen at `pathname`, if it is one. */
export function settingsIcon(pathname: string): LucideIcon | undefined {
  const path = pathname.replace(/\/$/, '')
  return (SETTINGS_ICONS as Record<string, LucideIcon>)[path]
}
