import { Stack } from 'expo-router'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useTheme } from '#/lib/theme'
import { menuUnder } from '#/nav/menu-under'
import { Redraw } from '#/ui/Redraw'

/** A page opened by a link still has the Menu to go back to. */
export const unstable_settings = { anchor: 'menu' }

interface StackHold {
  getState: () => { key: string; index: number; routes: { name: string }[] }
  dispatch: (action: { type: 'RESET'; payload: object; target: string }) => void
}

/**
 * The Menu is always under its pages: one opened from the home screen, from
 * another tab or from a panel arrives alone in the stack, and then neither
 * the « Menu » tab nor the way back finds the Menu.
 */
function MenuUnder({
  navigation,
  children,
}: {
  navigation: StackHold
  children: ReactNode
}) {
  useEffect(() => {
    const state = navigation.getState()
    const next = menuUnder(state)
    if (next)
      navigation.dispatch({ type: 'RESET', payload: next, target: state.key })
  }, [navigation])
  return children
}

/** The Menu and its pages, with the iPhone's own swipe to go back. */
export default function MenuLayout() {
  const theme = useTheme()
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
      screenLayout={({ children, navigation }) => (
        <MenuUnder navigation={navigation}>
          <Redraw>{children}</Redraw>
        </MenuUnder>
      )}
    />
  )
}
