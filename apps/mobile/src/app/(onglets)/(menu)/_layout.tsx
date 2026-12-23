import { Stack } from 'expo-router'
import { useTheme } from '#/lib/theme'
import { Redraw } from '#/ui/Redraw'

/** A page opened by a link still has the Menu to go back to. */
export const unstable_settings = { anchor: 'menu' }

/** The Menu and its pages, with the iPhone's own swipe to go back. */
export default function MenuLayout() {
  const theme = useTheme()
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
      }}
      screenLayout={({ children }) => <Redraw>{children}</Redraw>}
    />
  )
}
