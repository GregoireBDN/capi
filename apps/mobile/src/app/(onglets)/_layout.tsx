import { router } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppTabBar } from '#/nav/AppTabBar'
import { useDataLocked, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { takeWelcome } from '#/lib/welcome'
import { useKeptLists } from '#/offline/kept-lists'
import { useSender } from '#/offline/use-sender'
import { Redraw } from '#/ui/Redraw'
import { barRoom } from '#/ui/TabBar'
import { Toaster } from '#/ui/Toast'

/**
 * What comes before the tabs: « Bienvenue » after a sign-up, or the password
 * when the session came back without its data key. Each is shown once: closed,
 * the key waits in Réglages.
 */
function useFirstStep() {
  const locked = useDataLocked()
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (takeWelcome()) router.push('/bienvenue')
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
  const { bottom } = useSafeAreaInsets()
  useFirstStep()
  // What waits on the phone is sent, and what Capi shows without a network
  // is kept, while a user is signed in (#1353).
  const userId = useMe().data?.id ?? ''
  useSender(userId)
  useKeptLists(userId)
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
