import { offersRecoveryKey } from '@capi/shared/security'
import { useQuery } from '@tanstack/react-query'
import { router, usePathname } from 'expo-router'
import { Tabs } from 'expo-router/js-tabs'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppTabBar } from '#/nav/AppTabBar'
import { dataKeyQuery, useDataLocked, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { takeWelcome, useWelcomeInTheWay, welcomeOpens } from '#/lib/welcome'
import { useKeptLists } from '#/offline/kept-lists'
import { useSender } from '#/offline/use-sender'
import { Redraw } from '#/ui/Redraw'
import { barRoom } from '#/ui/TabBar'
import { Toaster } from '#/ui/Toast'

/** The home screen, where the recovery key is offered. */
const HOME = '/'

/** Who was offered the recovery key since the app was opened. */
let offeredTo: string | null = null

/**
 * What comes before the tabs: « Bienvenue » after a sign-up, or the password
 * when the session came back without its data key. Each is shown once: closed,
 * the key waits in Réglages. Then the recovery key (#745), until it is typed
 * back: offered once each time the app is opened, on the home screen, and
 * for a new account only once the welcome is left (#1568), never over it.
 */
function useFirstStep(userId: string) {
  const locked = useDataLocked()
  const [asked, setAsked] = useState(false)
  const dataKey = useQuery(dataKeyQuery).data
  const welcome = useWelcomeInTheWay()
  const home = usePathname() === HOME
  useEffect(() => {
    if (!takeWelcome()) return
    welcomeOpens()
    router.push('/bienvenue')
  }, [])
  useEffect(() => {
    if (!home || userId === '') return
    const offered = offeredTo === userId
    if (!offersRecoveryKey({ dataKey, offered, welcome })) return
    offeredTo = userId
    router.push('/cle-de-secours')
  }, [home, userId, dataKey, welcome])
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
  // What waits on the phone is sent, and what Capi shows without a network
  // is kept, while a user is signed in (#1353).
  const userId = useMe().data?.id ?? ''
  useFirstStep(userId)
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
