import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { AppState, Platform, useWindowDimensions, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { LockGate } from '#/auth/LockGate'
import { Opening } from '#/launch/Opening'
import { useOutdated } from '#/lib/contract'
import { applyTheme, restoreDevice } from '#/lib/device'
import { GALLERY } from '#/lib/gallery'
import { setOffline } from '#/lib/offline/mode'
import { coverAgain, COVERS_IN_MS, useOpening } from '#/lib/opening'
import { opensOffline, queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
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
        <Opened />
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

/**
 * Capi's own letters, loaded before the first word is drawn. Letters that
 * cannot be loaded do not keep Capi closed: the phone's own are used.
 */
function useLetters(): boolean {
  const [loaded, failed] = useFonts({
    'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
    'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
    'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
    'InstrumentSans-Bold': require('../../assets/fonts/InstrumentSans-Bold.ttf'),
    'InstrumentSans-Figure': require('../../assets/fonts/InstrumentSans-Figure.ttf'),
  })
  return loaded || failed !== null
}

/** Who uses Capi, and whether it shows something without the server. */
interface Session {
  me: ReturnType<typeof useMe>
  offline: boolean
  /** Shown without the server's answer: the gallery, or no network. */
  shown: boolean
}

/**
 * The app under its opening (#1529): the cover stays, the launch screen's
 * mark at its place, until the letters are loaded and the server has named
 * the user or failed to; nothing empty is ever seen. The lock is under it.
 */
function Opened() {
  const dressed = useLetters()
  const me = useMe()
  const offline = useOpenedOffline(me)
  const outdated = useOutdated()
  const { covered } = useOpening()
  // The gallery is looked at without a server.
  const inGallery = usePathname().startsWith('/galerie') && GALLERY
  const shown = inGallery || offline
  // « Réessayer » asks again without forgetting the failure.
  const reading = me.isPending || (me.data === undefined && me.isFetching)
  return (
    <LockGate
      dressed={dressed}
      above={
        covered && (
          <Opening
            arrived={dressed && (shown || outdated || !reading)}
            failed={outdated || (me.data === undefined && !shown)}
          />
        )
      }
    >
      {dressed && (
        <ServerStrip>
          <Outdated>
            <Screens me={me} offline={offline} shown={shown} />
          </Outdated>
        </ServerStrip>
      )}
    </LockGate>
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

function Screens({ me, offline, shown }: Session) {
  const theme = useTheme()
  useReadAgainOnReturn()
  // The account's choice, made here or on another device.
  const chosen = me.data?.theme
  useEffect(() => {
    if (chosen) applyTheme(chosen)
  }, [chosen])
  // Until its email is verified, an account reads nothing (#567).
  const waiting = Boolean(me.data && !me.data.emailVerifiedAt)
  const { height } = useWindowDimensions()
  // Under the opening's cover: nothing to draw yet.
  if (me.isPending && !shown)
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  if (me.data === undefined && !shown)
    return (
      <LoadError
        error={me.error}
        // The loader comes back over this screen, then the server is asked:
        // asking forgets the failure, and this screen with it.
        onRetry={() => {
          coverAgain()
          setTimeout(() => void me.refetch(), COVERS_IN_MS)
        }}
        busy={me.isFetching}
      />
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
          {/* Its own edge swipe goes back a step (`bienvenue.tsx`): the
              system's would close the whole welcome. */}
          <Stack.Screen
            name="bienvenue"
            options={{ animation: 'fade', gestureEnabled: false }}
          />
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
      {signedIn && me.data && <NotificationTaps userId={me.data.id} />}
    </>
  )
}
