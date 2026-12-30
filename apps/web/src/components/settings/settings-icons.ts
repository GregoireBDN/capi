import { SETTINGS } from '@capi/shared/settings-list'
import type { SettingId } from '@capi/shared/settings-list'
import type { ComponentType } from 'react'
import { glyphIcon } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

/** Each setting's screen. */
export const SETTING_ROUTES = {
  security: ROUTES.settingsSecurity,
  notifications: ROUTES.settingsNotifications,
  appearance: ROUTES.settingsAppearance,
  modules: ROUTES.settingsModules,
  capture: ROUTES.settingsCapture,
  install: ROUTES.settingsInstall,
  categories: ROUTES.categories,
  rules: ROUTES.rules,
  contacts: ROUTES.settingsContacts,
  cars: ROUTES.settingsCars,
  words: ROUTES.settingsWords,
  users: ROUTES.settingsUsers,
  data: ROUTES.settingsData,
  privacy: ROUTES.settingsPrivacy,
} as const satisfies Record<SettingId, string>

type Icon = ComponentType<{ className?: string }>

/**
 * Each settings screen's icon, the one of its row, for the tile before its
 * title and the search (the owner, 2026-12-24: every page has its icon).
 */
const ICONS: Partial<Record<string, Icon>> = {
  [ROUTES.settingsAccount]: glyphIcon('user'),
  ...Object.fromEntries(
    (Object.keys(SETTINGS) as SettingId[]).map((id) => [
      SETTING_ROUTES[id],
      glyphIcon(SETTINGS[id].glyph),
    ]),
  ),
}

/** The icon of the settings screen at `pathname`, if it is one. */
export function settingsIcon(pathname: string): Icon | undefined {
  return ICONS[pathname.replace(/\/$/, '')]
}
