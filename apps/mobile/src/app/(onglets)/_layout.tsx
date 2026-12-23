import { Tabs } from 'expo-router/js-tabs'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppTabBar } from '#/nav/AppTabBar'
import { useTheme } from '#/lib/theme'
import { Redraw } from '#/ui/Redraw'
import { barRoom } from '#/ui/TabBar'
import { Toaster } from '#/ui/Toast'

/** The four places of the tab bar; every other page opens inside « Menu ». */
export default function TabsLayout() {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Tabs
        tabBar={(props) => <AppTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: theme.background },
        }}
        // « Menu » is a stack: it does this for its own pages.
        screenLayout={({ children, route }) =>
          route.name === '(menu)' ? (
            <>{children}</>
          ) : (
            <Redraw>{children}</Redraw>
          )
        }
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="budget" />
        <Tabs.Screen name="transactions" />
        <Tabs.Screen name="(menu)" />
      </Tabs>
      <Toaster above={barRoom(bottom)} />
    </View>
  )
}
