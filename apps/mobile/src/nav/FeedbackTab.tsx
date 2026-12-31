import { FEEDBACK_TAB, TAB_SPRING } from '@capi/shared/feedback-tab'
import { usePathname } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Keyboard,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import {
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { FullWindowOverlay } from 'react-native-screens'
import { useCovering } from '#/lib/covering'
import { keepSawFeedbackTab, sawFeedbackTab } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { FeedbackDrop } from '#/ui/FeedbackDrop'
import { Press } from '#/ui/Press'
import { tellAbout } from './page-picture'

/** A half panel has taken its place in the window by then. */
const PANEL_IN_MS = 90

/** The welcome's blue, and the code's screen that wears it. */
const BLUE_SCREENS: ReadonlySet<string> = new Set([
  '/bienvenue',
  '/cle-de-secours',
])

/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31), as on
 * the web: a drop of blue on the right edge, over every page and every open
 * panel, which stretches into « Un retour » and says something about what is
 * shown. For a tester only.
 */
export function FeedbackTab() {
  const user = useMe().data
  return user?.testerSince && user.emailVerifiedAt ? <TesterTab /> : null
}

function TesterTab() {
  const path = usePathname()
  // Never on the picture it takes, nor over the panel it opens.
  const covering = useCovering() !== null
  const { open, tell } = useTelling(path)
  const over = useOverPanels(path)
  if (covering || path === '/retour') return null
  const tab = <Tab open={open} onPress={tell} onBlue={BLUE_SCREENS.has(path)} />
  if (Platform.OS !== 'ios') return tab
  return (
    <FullWindowOverlay
      key={over}
      // The app under it stays there for VoiceOver.
      unstable_accessibilityContainerViewIsModal={false}
    >
      {tab}
    </FullWindowOverlay>
  )
}

/**
 * On an iPhone a half panel comes into the window over what was there: the
 * tab takes its place in it again once a page or a panel has opened.
 */
function useOverPanels(path: string): number {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (Platform.OS !== 'ios') return
    const timer = setTimeout(() => setTurn((last) => last + 1), PANEL_IN_MS)
    return () => clearTimeout(timer)
  }, [path])
  return turn
}

/** The spring, what a touch does, and the first time it shows itself. */
function useTelling(path: string) {
  const still = useReducedMotion()
  const open = useSharedValue(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const go = useCallback(
    (to: 0 | 1) => {
      open.value = withSpring(to, to ? TAB_SPRING.open : TAB_SPRING.close)
    },
    [open],
  )
  useEffect(() => {
    if (!sawFeedbackTab()) {
      const { after, during } = FEEDBACK_TAB.shows
      timer.current = setTimeout(() => {
        keepSawFeedbackTab()
        go(1)
        timer.current = setTimeout(() => go(0), during)
      }, after)
    }
    return () => clearTimeout(timer.current)
  }, [go])
  const tell = () => {
    clearTimeout(timer.current)
    haptic.open()
    Keyboard.dismiss()
    go(1)
    timer.current = setTimeout(
      () => void tellAbout(path).then(() => go(0)),
      still ? 0 : FEEDBACK_TAB.opensAfter,
    )
  }
  return { open, tell }
}

function Tab({
  open,
  onPress,
  onBlue,
}: {
  open: SharedValue<number>
  onPress: () => void
  /** The welcome is all blue: the drop is white there. */
  onBlue: boolean
}) {
  const theme = useTheme()
  const { height } = useWindowDimensions()
  const { width: side, height: tall } = FEEDBACK_TAB.touch
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          right: 0,
          top: height * FEEDBACK_TAB.top - tall / 2,
          width: side,
          height: tall,
        }}
      >
        <View style={{ position: 'absolute', right: 0, top: tall / 2 }}>
          <FeedbackDrop
            open={open}
            fill={onBlue ? theme.onPrimary : undefined}
            ink={onBlue ? theme.primary : undefined}
          />
        </View>
        <Press
          sink={1}
          accessibilityLabel={FEEDBACK_TAB.name}
          onPress={onPress}
          style={StyleSheet.absoluteFill}
        />
      </View>
    </View>
  )
}
