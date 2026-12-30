import { SETTINGS } from '@capi/shared/settings-list'
import type { SettingId } from '@capi/shared/settings-list'
import type { Href } from 'expo-router'
import { glyphIcon } from '#/ui/Glyph'
import type { IconType } from '#/ui/Glyph'

/** The settings this app has: inviting stays on the web. */
export type AppSetting = Exclude<SettingId, 'users'>

export const ONLY_ON_WEB = ['users'] as const satisfies readonly SettingId[]

/** Each setting's screen. */
export const SETTING_PAGES: Record<AppSetting, Href> = {
  security: '/settings/security',
  notifications: '/settings/notifications',
  appearance: '/settings/appearance',
  modules: '/settings/modules',
  capture: '/settings/capture',
  tools: '/assistants',
  categories: '/categories',
  rules: '/rules',
  contacts: '/owed/contacts',
  cars: '/settings/cars',
  words: '/settings/words',
  data: '/settings/data',
  privacy: '/settings/privacy',
}

const icon = (id: AppSetting) => glyphIcon(SETTINGS[id].glyph)

/** Each screen's icon beside its title: the one of its row (#1643). */
export const SETTING_ICONS: Record<AppSetting | 'account', IconType> = {
  account: glyphIcon('user'),
  security: icon('security'),
  notifications: icon('notifications'),
  appearance: icon('appearance'),
  modules: icon('modules'),
  capture: icon('capture'),
  tools: icon('tools'),
  categories: icon('categories'),
  rules: icon('rules'),
  contacts: icon('contacts'),
  cars: icon('cars'),
  words: icon('words'),
  data: icon('data'),
  privacy: icon('privacy'),
}
