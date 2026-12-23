import { applyDiscreet, isDiscreet } from '@capi/shared/discreet'
import * as SecureStore from 'expo-secure-store'
import { Appearance, Platform } from 'react-native'
import type { UserDto } from '#/api/types.gen'

/** What this phone keeps by itself, read before the first screen is drawn. */
const DISCREET = 'capi.discreet'
const THEME = 'capi.theme'

export type ThemeChoice = UserDto['theme']

const web = Platform.OS === 'web'

function read(key: string): string | null {
  try {
    return web ? localStorage.getItem(key) : SecureStore.getItem(key)
  } catch {
    return null
  }
}

function keep(key: string, value: string) {
  try {
    if (web) localStorage.setItem(key, value)
    else SecureStore.setItem(key, value)
  } catch {
    // Nothing kept: the choice lasts until the app is closed.
  }
}

/** Draws the app in `theme`; « auto » follows the phone. */
export function applyTheme(theme: ThemeChoice) {
  // The browser build follows the browser.
  if (!web) Appearance.setColorScheme(theme)
  keep(THEME, theme)
}

export function toggleDiscreet() {
  applyDiscreet(!isDiscreet())
  keep(DISCREET, isDiscreet() ? '1' : '0')
}

/** Once, at the start: the amounts are never seen in clear, nor a wrong theme. */
export function restoreDevice() {
  applyDiscreet(read(DISCREET) === '1')
  const theme = read(THEME)
  if (theme === 'light' || theme === 'dark') applyTheme(theme)
}
