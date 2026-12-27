import * as SplashScreen from 'expo-splash-screen'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'
import { NO_ANSWER_NOTES } from '#/lib/no-answer'
import { namePlace, setCarries, uncover, useOpening } from '#/lib/opening'
import { useTheme } from '#/lib/theme'
import { useNoAnswer } from '#/lib/use-no-answer'
import { T } from '#/ui/T'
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

/** How long the server may stay silent before the cover says so. */
const QUIET_MS = 3000

/** Why Capi still waits (#1350): the phone's network, or a silent server. */
function Why() {
  const theme = useTheme()
  const why = useNoAnswer()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), QUIET_MS)
    return () => clearTimeout(timer)
  }, [])
  if (!slow) return null
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', bottom: '22%', left: 24, right: 24 }}
    >
      <T color={theme.muted} style={{ textAlign: 'center' }}>
        {NO_ANSWER_NOTES[why]}
      </T>
    </View>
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
    <>
      <Scene
        arrived={arrived}
        failed={failed}
        again={again}
        findName={namePlace}
        onDrawn={hideLaunchScreen}
        onGone={uncover}
      />
      {!arrived && <Why />}
    </>
  )
}
