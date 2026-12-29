import { router } from 'expo-router'

/** « Ranger », where the documents wait until each is filed. */
export const FILING = '/filing' as const

/** The list closes: the page left for it is under it, home otherwise. */
export function closeArrival() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}

/** « Continuer »: the list closes, then « Ranger » opens in the Menu. */
export function goToFiling() {
  closeArrival()
  router.navigate(FILING)
}
