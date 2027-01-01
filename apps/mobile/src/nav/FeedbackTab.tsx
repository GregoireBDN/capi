import { FEEDBACK_TAB } from '@capi/shared/feedback-tab'
import { usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import { FullWindowOverlay } from 'react-native-screens'
import { useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { FeedbackDrop } from '#/ui/FeedbackDrop'
import { Press } from '#/ui/Press'
import { useTelling } from './use-telling'

/** Asleep, it is out of the screen that far, its shadow too. */
const OUT = 48

/** A half panel has taken its place in the window by then. */
const PANEL_IN_MS = 90

/** The welcome's blue, and the screens that wear it. */
const BLUE_SCREENS: ReadonlySet<string> = new Set([
  '/bienvenue',
  '/demo',
  '/cle-de-secours',
])

/**
 * The testers' tab (#1845, the owner's « Goutte bleue », 2026-12-31), as on
 * the web: a drop of blue on the right edge, over every page and every open
 * panel, which stretches into « Un retour » when touched or pulled, and says something about what is
 * shown. For a tester only.
 */
export function FeedbackTab() {
  const user = useMe().data
  return user?.testerSince && user.emailVerifiedAt ? <TesterTab /> : null
}

function TesterTab() {
  const path = usePathname()
  const telling = useTelling(path)
  const over = useOverPanels(path)
  // Not over the page it opens.
  if (path === '/retour') return null
  const tab = <Tab {...telling} onBlue={BLUE_SCREENS.has(path)} />
  if (Platform.OS !== 'ios') return tab
  return (
    <FullWindowOverlay
      key={over}
      // The app under it stays there for VoiceOver.
      unstable_accessibilityContainerViewIsModal={false}
    >
      <GestureHandlerRootView style={{ flex: 1 }} pointerEvents="box-none">
        {tab}
      </GestureHandlerRootView>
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

function Tab({
  open,
  aside,
  touched,
  pulling,
  onBlue,
}: ReturnType<typeof useTelling> & {
  /** The welcome is all blue: the drop is white there. */
  onBlue: boolean
}) {
  const theme = useTheme()
  const { height } = useWindowDimensions()
  const { width: side, height: tall } = FEEDBACK_TAB.touch
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateX: aside.value * OUT }],
  }))
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={pulling}>
        <View
          collapsable={false}
          style={{
            position: 'absolute',
            right: 0,
            top: height * FEEDBACK_TAB.top - tall / 2,
            width: side,
            height: tall,
          }}
        >
          <Animated.View
            style={[{ position: 'absolute', right: 0, top: tall / 2 }, placed]}
          >
            <FeedbackDrop
              open={open}
              fill={onBlue ? theme.onPrimary : undefined}
              ink={onBlue ? theme.primary : undefined}
            />
          </Animated.View>
          <Press
            sink={1}
            accessibilityLabel={FEEDBACK_TAB.name}
            onPress={touched}
            style={StyleSheet.absoluteFill}
          />
        </View>
      </GestureDetector>
    </View>
  )
}
