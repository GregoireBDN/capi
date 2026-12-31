import { router } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useMessage } from '#/announcements/use-message'
import { useOfflineLeftovers } from '#/launch/offline-leftovers'
import { AppTabBar } from '#/nav/AppTabBar'
import { useDataLocked, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { takeWelcome, welcomeOpens } from '#/lib/welcome'
import { Redraw } from '#/ui/Redraw'

/**
 * What comes before the tabs: « Bienvenue » after a sign-up, or the password
 * when the session came back without its data key. Each is shown once: closed,
 * the key waits in Réglages. The « Code anti-oubli » is the welcome's last
 * screen and never opens by itself after it (the owner, 2026-12-31).
 */
function useFirstStep() {
  const locked = useDataLocked()
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!takeWelcome()) return
    welcomeOpens()
    router.push('/bienvenue')
  }, [])
  useEffect(() => {
    if (!locked || asked) return
    setAsked(true)
    router.push('/ouvrir')
  }, [locked, asked])
}

/** The four places of the tab bar; every other page opens inside « Menu ». */
export default function TabsLayout() {
  const theme = useTheme()
  const user = useMe().data
  useFirstStep()
  useMessage(user)
  useOfflineLeftovers(user?.id ?? '')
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
    </View>
  )
}
