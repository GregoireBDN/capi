import { router } from 'expo-router'
import { isSettingsPage } from '#/lib/pages'

/** The pages that are a tab: Réglages opens in another tab's stack. */
const TABS = ['/', '/budget', '/transactions']

/** The tab left for Réglages, when it was opened from one. */
let tab: string | null = null

/** The header's wheel: Réglages, from any page. */
export function openSettings(from: string) {
  if (isSettingsPage(from)) {
    router.dismissTo('/settings')
    return
  }
  tab = TABS.includes(from) ? from : null
  router.push('/settings')
}

/**
 * Back to the page left for Réglages: its tab, else the page under it in
 * the stack, as it was.
 */
export function leaveSettings() {
  if (tab !== null) router.navigate(tab)
  else if (router.canGoBack()) router.back()
  else router.navigate('/')
}
