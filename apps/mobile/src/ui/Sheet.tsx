import { useNavigation, usePreventRemove } from 'expo-router'
import type { NativeStackNavigationOptions } from 'expo-router'
import type { ReactNode } from 'react'
import { Alert, Platform, View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { SurfaceContext, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { radii } from '#/lib/tokens'

/** As tall as a half panel gets: the page stays in sight behind it. */
export const TALL = 0.92

/**
 * A route shown as the iPhone's own half panel: its grabber, its spring, a
 * swipe down closes it. `height` is a share of the screen, and stays the same
 * whatever the panel shows.
 */
export const panelOptions = (
  theme: Theme,
  height = TALL,
): NativeStackNavigationOptions => ({
  presentation: 'formSheet',
  sheetAllowedDetents: [height],
  sheetGrabberVisible: true,
  sheetCornerRadius: radii.sheet,
  contentStyle: { backgroundColor: theme.panel, flex: 1 },
})

/**
 * The root of every page shown as a `formSheet`: pale blue, with white cards
 * on it (`useTheme` gives a panel's own colours inside).
 *
 * On iOS, react-native-screens follows the first child of each view down to a
 * scroll view and gives it the sheet's own frame. While the sheet rises that
 * frame starts below the screen, so the content can stay out of sight. The
 * empty view, first in line, ends that search: React's layout is kept.
 */
export function Sheet({ children }: { children: ReactNode }) {
  const theme = useTheme()
  return (
    <SurfaceContext.Provider value="panel">
      <View style={{ flex: 1, backgroundColor: theme.panel }}>
        <View collapsable={false} />
        {children}
      </View>
    </SurfaceContext.Provider>
  )
}

/** What a page plays before it goes: it calls `leave` at its end. */
export type Leaving = (leave: () => void) => void

const atOnce: Leaving = (leave) => leave()

/**
 * Asks « Abandonner la saisie ? » when a panel closes on something typed.
 * What it returns lets the panel go: call it once saved, before going back.
 */
export function useUnsaved(
  unsaved: boolean,
  leaving: Leaving = atOnce,
): () => void {
  const navigation = useNavigation()
  const letGo = usePreventRemove(unsaved, ({ data }) => {
    const leave = () =>
      leaving(() => {
        letGo()
        navigation.dispatch(data.action)
      })
    // A browser has no such question: that build is for screenshots only.
    if (Platform.OS === 'web') return leave()
    haptic.key()
    Alert.alert('Abandonner la saisie ?', undefined, [
      { text: 'Continuer', style: 'cancel' },
      { text: 'Abandonner', style: 'destructive', onPress: leave },
    ])
  })
  return letGo
}
