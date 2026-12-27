import * as SplashScreen from 'expo-splash-screen'
import { useEffect } from 'react'
import { useReducedMotion } from 'react-native-reanimated'
import { namePlace, setCarries, uncover, useOpening } from '#/lib/opening'
import { Scene } from './Scene'

// The launch screen stays until the cover is drawn at its place.
SplashScreen.preventAutoHideAsync().catch(() => undefined)

/** Once the cover is on screen for good, the launch screen under it goes. */
function hideLaunchScreen() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => undefined)
    }),
  )
}

/**
 * The cover over the app while it opens (#1529), and again while
 * « Réessayer » asks the server after an opening that failed.
 */
export function Opening({
  arrived,
  failed,
}: {
  /** The first page, or its error screen, is ready under the cover. */
  arrived: boolean
  failed: boolean
}) {
  const { again } = useOpening()
  const still = useReducedMotion()
  useEffect(() => setCarries(!still), [still])
  return (
    <Scene
      arrived={arrived}
      failed={failed}
      again={again}
      findName={namePlace}
      onDrawn={hideLaunchScreen}
      onGone={uncover}
    />
  )
}
