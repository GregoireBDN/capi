import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AppState, Platform, useWindowDimensions, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { LockGate } from '#/auth/LockGate'
import { applyTheme, restoreDevice } from '#/lib/device'
import { GALLERY } from '#/lib/gallery'
import { setOffline } from '#/lib/offline/mode'
import { opensOffline, queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Opening } from '#/nav/Opening'
import { NotificationTaps } from '#/nav/NotificationTaps'
import { Outdated } from '#/nav/Outdated'
import { PANELS } from '#/nav/panels'
import { SERVER, ServerStrip } from '#/nav/ServerStrip'
import { MONTHS_HEIGHT } from '#/ui/ask-month'
import { LoadError } from '#/ui/LoadError'
import { panelOptions, TALL } from '#/ui/Sheet'

restoreDevice()

/** The add panel, open to a signed-in user and without a network. */
const ADD = 'ajouter'

/** Coming back to the app reads again what is no longer fresh. */
function useReadAgainOnReturn() {
  useEffect(() => {
    if (Platform.OS === 'web') return
    const state = AppState.addEventListener('change', (now) =>
      focusManager.setFocused(now === 'active'),
    )
    return () => state.remove()
  }, [])
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ServerStrip>
          <Dressed>
            <Outdated>
              <LockGate>
                <Screens />
              </LockGate>
            </Outdated>
          </Dressed>
        </ServerStrip>
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

/** Capi's own letters, loaded before the first word is drawn. */
function Dressed({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const [fonts] = useFonts({
    'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
    'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
    'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
    'InstrumentSans-Bold': require('../../assets/fonts/InstrumentSans-Bold.ttf'),
    'InstrumentSans-Figure': require('../../assets/fonts/InstrumentSans-Figure.ttf'),
  })
  return fonts ? (
    children
  ) : (
    <View style={{ flex: 1, backgroundColor: theme.background }} />
  )
}

/**
 * No answer from the server, and the phone keeps what Capi shows without
 * one (#1353). It lasts until the server names the user again, whatever the
 * tries in between say.
 */
function useOpenedOffline(me: ReturnType<typeof useMe>): boolean {
  const [offline, setOpened] = useState(false)
  const next = me.data === undefined ? offline || opensOffline(me.error) : false
  if (next !== offline) setOpened(next)
  useEffect(() => setOffline(next), [next])
  return next
}

/**
 * Where a page that is not open now leads. Left to itself, the router of an
 * iPhone opens the page with the shortest name: `/oubli`, not the sign-in.
 */
function openPage(now: {
  waiting: boolean
  signedIn: boolean
  offline: boolean
}): string {
  if (now.waiting) return 'verification'
  if (now.signedIn) return '(onglets)'
  return now.offline ? 'hors-ligne' : 'connexion'
}

/**
 * The opening, lying over what it opens on until its last move (#1350).
 * « Réessayer » plays it again: the same wait, then the page or the error.
 */
function useOpening(me: ReturnType<typeof useMe>, skipped: boolean) {
  const [opened, setOpened] = useState(skipped)
  const [round, setRound] = useState(0)
  // Asked again after a failure, the opening waits as at launch.
  const [again, setAgain] = useState(false)
  const failed = me.data === undefined && !skipped
  const asking = !skipped && (me.isPending || again)
  const end = failed ? 'error' : 'page'
  return {
    failed,
    retry: () => {
      setRound(round + 1)
      setOpened(false)
      setAgain(true)
      void me.refetch().finally(() => setAgain(false))
    },
    opening: opened ? null : (
      <Opening
        key={round}
        end={asking ? null : end}
        onDone={() => setOpened(true)}
      />
    ),
  }
}

function Screens() {
  const theme = useTheme()
  const me = useMe()
  const offline = useOpenedOffline(me)
  useReadAgainOnReturn()
  // The account's choice, made here or on another device.
  const chosen = me.data?.theme
  useEffect(() => {
    if (chosen) applyTheme(chosen)
  }, [chosen])
  // Until its email is verified, an account reads nothing (#567).
  const waiting = Boolean(me.data && !me.data.emailVerifiedAt)
  const { height } = useWindowDimensions()
  // The gallery is looked at without a server.
  const inGallery = usePathname().startsWith('/galerie') && GALLERY
  const shown = inGallery || offline
  const { opening, failed, retry } = useOpening(me, shown)
  if (me.isPending && !shown) return opening
  if (failed)
    return (
      <>
        <LoadError error={me.error} onRetry={retry} busy={me.isFetching} />
        {opening}
      </>
    )
  const signedIn = Boolean(me.data) && !waiting
  const open = openPage({ waiting, signedIn, offline })
  return (
    <>
      <StatusBar style={SERVER ? 'light' : 'auto'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={signedIn} redirectTo={open}>
          <Stack.Screen name="(onglets)" />
          <Stack.Screen name="dashboard" />
          <Stack.Screen name="bienvenue" options={{ animation: 'fade' }} />
          {PANELS.filter(({ name }) => name !== ADD).map((panel) => (
            <Stack.Screen
              key={panel.name}
              name={panel.name}
              options={panelOptions(theme, panel.height)}
            />
          ))}
        </Stack.Protected>
        {/* Adding works without a network too: the entry waits on the phone. */}
        <Stack.Protected guard={signedIn || offline} redirectTo={open}>
          <Stack.Screen name={ADD} options={panelOptions(theme)} />
        </Stack.Protected>
        <Stack.Protected guard={offline} redirectTo={open}>
          <Stack.Screen name="hors-ligne" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={waiting} redirectTo={open}>
          <Stack.Screen name="verification" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!me.data && !offline} redirectTo={open}>
          <Stack.Screen name="connexion" options={{ animation: 'fade' }} />
          <Stack.Screen name="oubli" />
          <Stack.Screen name="inscription" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn || GALLERY} redirectTo={open}>
          <Stack.Screen
            name="mois"
            options={panelOptions(
              theme,
              Math.min(MONTHS_HEIGHT / height, TALL),
            )}
          />
        </Stack.Protected>
        <Stack.Protected guard={GALLERY} redirectTo={open}>
          <Stack.Screen name="galerie/index" />
          <Stack.Screen name="galerie/[partie]" />
          <Stack.Screen name="galerie/etapes" options={panelOptions(theme)} />
          <Stack.Screen
            name="galerie/fiche"
            options={panelOptions(theme, 0.6)}
          />
        </Stack.Protected>
      </Stack>
      {opening}
      {signedIn && me.data && <NotificationTaps userId={me.data.id} />}
    </>
  )
}
