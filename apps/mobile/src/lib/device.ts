import { applyDiscreet, isDiscreet } from '@capi/shared/discreet'
import * as SecureStore from 'expo-secure-store'
import { Appearance, Platform } from 'react-native'
import type { UsageStore } from '@capi/shared/usage-recorder'
import type { UserDto } from '#/api/types.gen'
import type { JarStore } from './cookie-jar'

/** What this phone keeps by itself, read before the first screen is drawn. */
const DISCREET = 'capi.discreet'
const THEME = 'capi.theme'
const UNLOCKED = 'capi.unlocked'
const SESSION = 'capi.session'
const DRAFT = 'capi.draft'
const WORTH_YEARS = 'capi.worth-years'
const SYNCED_AT = 'capi.sync-all.at'
const PUSH_PHONE = 'capi.push-phone'
const USAGE = 'capi.usage'
const READ_ALOUD = 'capi.read-aloud'
const SILENT_TOLD = 'capi.read-aloud-silent'
const TAB_SEEN = 'capi.feedback-tab-seen'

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

/**
 * The session's cookies in the Keychain: encrypted, never in a backup nor on
 * another phone. Readable while the phone is locked once it was opened since
 * its start: an answer may come back just after the screen goes dark, and
 * losing a renewed session would sign out.
 */
export function keptSession(origin: string): JarStore {
  const key = `${SESSION}.${origin.replace(/[^\w.-]/g, '_')}`
  return {
    read: () => read(key),
    write: (value) => {
      try {
        SecureStore.setItem(key, value, {
          keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
        })
      } catch {
        // Held in memory: the session lasts until the app is closed.
      }
    },
  }
}

/** Whether coming back to the app asks for Face ID; yes until switched off. */
export const locksWithFaceId = () => !web && read(UNLOCKED) !== '1'
export const setLocksWithFaceId = (locks: boolean) =>
  keep(UNLOCKED, locks ? '0' : '1')

/**
 * What was being added when the app closed (#1334), as text. In the Keychain
 * like the session: it holds an amount and a label.
 */
export const keptDraft = () => read(DRAFT) || null
export const keepDraft = (text: string | null) => keep(DRAFT, text ?? '')

/**
 * When this phone last read everything by itself (#1831), in milliseconds;
 * 0 when never. Once a day.
 */
export const syncedAt = () => Number(read(SYNCED_AT)) || 0
export const keepSyncedAt = (at: number) => keep(SYNCED_AT, String(at))

/** The testers' tab showed itself on this phone (#1845): once is enough. */
export const sawFeedbackTab = () => read(TAB_SEEN) === '1'
export const keepSawFeedbackTab = () => keep(TAB_SEEN, '1')

/** The assistant's answers read by themselves (#1677); no until switched on. */
export const readsAloud = () => read(READ_ALOUD) === '1'
export const keepReadsAloud = (on: boolean) => keep(READ_ALOUD, on ? '1' : '0')

/** True the first time only: the silent mode is told once on this phone. */
export function firstListen(): boolean {
  if (read(SILENT_TOLD) === '1') return false
  keep(SILENT_TOLD, '1')
  return true
}

/** Signed out: this phone keeps nothing of the account, choices included. */
export function forgetDevice() {
  keepDraft(null)
  keepSyncedAt(0)
  keepPushPhone(null)
  keepReadsAloud(false)
  forgetUsageNames()
  applyTheme('auto')
  applyDiscreet(false)
  keep(DISCREET, '0')
  setLocksWithFaceId(true)
}

/** Draws the app in `theme`; « auto » follows the phone. */
export function applyTheme(theme: ThemeChoice) {
  // The browser build follows the browser.
  if (!web) Appearance.setColorScheme(theme)
  keep(THEME, theme)
}

/** The period last picked under the net worth's curve, in years. */
export const worthYears = () => Number(read(WORTH_YEARS)) || 1
export const keepWorthYears = (years: number) =>
  keep(WORTH_YEARS, String(years))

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

/**
 * The phone as the API registered it for its notifications (#1352), as
 * `push-state.ts` writes it. Null when it is not registered.
 */
export const keptPushPhone = () => read(PUSH_PHONE) || null
export const keepPushPhone = (text: string | null) =>
  keep(PUSH_PHONE, text ?? '')

/**
 * The names a tester's counters already sent this week (#1681), for one user
 * only: after « capi.usage » nothing but names from closed lists.
 */
export const usageNames = (userId: string): UsageStore => ({
  read: () => {
    const kept = read(USAGE)
    return kept?.startsWith(userId) ? kept.slice(userId.length) : null
  },
  write: (value) => keep(USAGE, userId + value),
})
export const forgetUsageNames = () => {
  if (read(USAGE)) keep(USAGE, '')
}
