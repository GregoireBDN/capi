import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { router, Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { AppState, Platform, useWindowDimensions, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { LockGate } from '#/auth/LockGate'
import { applyTheme, restoreDevice } from '#/lib/device'
import { GALLERY } from '#/lib/gallery'
import { queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SERVER, ServerStrip } from '#/nav/ServerStrip'
import { MONTHS_HEIGHT } from '#/ui/ask-month'
import { LoadError } from '#/ui/LoadError'
import { panelOptions, TALL } from '#/ui/Sheet'

restoreDevice()

// TEMPORARY (#1327): what the app does on the simulator, in the API's log.
const PROBE = process.env.EXPO_PUBLIC_PROBE
const T0 = Date.now()
function probe(text: string) {
  if (PROBE)
    void fetch(
      `http://localhost:4000/api/probe/${PROBE}/${Date.now() - T0}/${encodeURIComponent(text)}`,
    ).catch(() => undefined)
}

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
            <LockGate>
              <Screens />
            </LockGate>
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

function Screens() {
  const theme = useTheme()
  const me = useMe()
  const path = usePathname()
  const state = `${me.status}-${me.fetchStatus}-${JSON.stringify(me.data)?.slice(0, 20)}-${String(me.error)}`
  useEffect(() => {
    probe(`me ${state}`)
  }, [state])
  useEffect(() => {
    probe(`path ${path}`)
  }, [path])
  useEffect(() => {
    const timer = setInterval(() => probe('alive'), 5000)
    return () => clearInterval(timer)
  }, [])
  useReadAgainOnReturn()
  // The account's choice, made here or on another device.
  const chosen = me.data?.theme
  useEffect(() => {
    if (chosen) applyTheme(chosen)
  }, [chosen])
  // Until its email is verified, an account reads nothing (#567).
  const waiting = Boolean(me.data && !me.data.emailVerifiedAt)
  useEffect(() => {
    // Left to itself, the router may open a panel once the sign-in is gone.
    if (waiting) router.replace('/verification')
  }, [waiting])
  const { height } = useWindowDimensions()
  // The gallery is looked at without a server.
  const inGallery = usePathname().startsWith('/galerie') && GALLERY
  if (me.isPending && !inGallery)
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  if (me.data === undefined && !inGallery)
    return (
      <LoadError
        error={me.error}
        onRetry={() => void me.refetch()}
        busy={me.isFetching}
      />
    )
  const signedIn = Boolean(me.data) && !waiting
  return (
    <>
      <StatusBar style={SERVER ? 'light' : 'auto'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(onglets)" />
          <Stack.Screen name="dashboard" />
          <Stack.Screen name="bienvenue" options={{ animation: 'fade' }} />
          <Stack.Screen name="ajouter" options={panelOptions(theme)} />
          <Stack.Screen name="ouvrir" options={panelOptions(theme)} />
        </Stack.Protected>
        <Stack.Protected guard={waiting}>
          <Stack.Screen name="verification" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!me.data}>
          <Stack.Screen name="connexion" options={{ animation: 'fade' }} />
          <Stack.Screen name="oubli" />
          <Stack.Screen name="inscription" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn || GALLERY}>
          <Stack.Screen
            name="mois"
            options={panelOptions(
              theme,
              Math.min(MONTHS_HEIGHT / height, TALL),
            )}
          />
        </Stack.Protected>
        <Stack.Protected guard={GALLERY}>
          <Stack.Screen name="galerie/index" />
          <Stack.Screen name="galerie/[partie]" />
          <Stack.Screen name="galerie/etapes" options={panelOptions(theme)} />
          <Stack.Screen
            name="galerie/fiche"
            options={panelOptions(theme, 0.6)}
          />
        </Stack.Protected>
      </Stack>
    </>
  )
}
