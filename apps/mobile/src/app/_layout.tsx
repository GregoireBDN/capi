import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { AppState, Platform, useWindowDimensions, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { UserDto } from '#/api/types.gen'
import { LockGate } from '#/auth/LockGate'
import { Opening } from '#/launch/Opening'
import { useOutdated } from '#/lib/contract'
import { applyTheme, restoreDevice } from '#/lib/device'
import { isExample } from '#/lib/example'
import { GALLERY } from '#/lib/gallery'
import { coverAgain, COVERS_IN_MS, useOpening } from '#/lib/opening'
import { queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { usageTouched, useUsage } from '#/lib/usage'
import { ExampleFrame } from '#/nav/ExampleFrame'
import { FeedbackTab } from '#/nav/FeedbackTab'
import { NotificationTaps } from '#/nav/NotificationTaps'
import { Outdated } from '#/nav/Outdated'
import { PANELS } from '#/nav/panels'
import { ScreenshotOffer } from '#/nav/ScreenshotOffer'
import { SERVER, ServerStrip, STRIP } from '#/nav/ServerStrip'
import { SharedFiles } from '#/nav/SharedFiles'
import { ThemeFlood } from '#/nav/ThemeFlood'
import { MONTHS_HEIGHT } from '#/ui/ask-month'
import { LoadError } from '#/ui/LoadError'
import { panelOptions, TALL } from '#/ui/Sheet'
import { AskWindow } from '#/ui/AskWindow'
import { Toaster } from '#/ui/Toast'

restoreDevice()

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
    <GestureHandlerRootView style={{ flex: 1 }} onTouchStart={usageTouched}>
      <QueryClientProvider client={queryClient}>
        <ThemeFlood>
          <Opened />
        </ThemeFlood>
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

/** Who uses Capi, and whether a page is shown without them. */
interface Session {
  me: ReturnType<typeof useMe>
  /** The gallery, looked at without a server. */
  inGallery: boolean
}

/**
 * The app under its opening (#1529): the cover stays, the launch screen's
 * mark at its place, until the letters are loaded and the server has named
 * the user or failed to; nothing empty is ever seen. The lock is under it.
 */
function Opened() {
  const dressed = useLetters()
  const me = useMe()
  const outdated = useOutdated()
  const { covered } = useOpening()
  const { top } = useSafeAreaInsets()
  const inGallery = usePathname().startsWith('/galerie') && GALLERY
  // « Réessayer » asks again without forgetting the failure.
  const reading = me.isPending || (me.data === undefined && me.isFetching)
  return (
    <LockGate
      dressed={dressed}
      floating={
        !covered && (
          <>
            <FeedbackTab />
            <AskWindow />
            <Toaster top={STRIP || top} />
          </>
        )
      }
      above={
        covered && (
          <Opening
            arrived={dressed && (inGallery || outdated || !reading)}
            failed={outdated || (me.data === undefined && !inGallery)}
          />
        )
      }
    >
      {dressed && (
        <ServerStrip>
          <Outdated>
            <ExampleFrame on={isExample(me.data)}>
              <Screens me={me} inGallery={inGallery} />
            </ExampleFrame>
          </Outdated>
        </ServerStrip>
      )}
    </LockGate>
  )
}

/** What the app listens to for someone signed in; it draws nothing. */
function Listeners({ user }: { user: UserDto }) {
  useUsage(user)
  return (
    <>
      <NotificationTaps userId={user.id} />
      <SharedFiles userId={user.id} />
    </>
  )
}

function Screens({ me, inGallery }: Session) {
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
  if (me.isPending && !inGallery)
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  if (me.data === undefined && !inGallery)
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
  // Where a page that is not open now leads. Left to itself, the router of an
  // iPhone opens the page with the shortest name: `/oubli`, not the sign-in.
  let open = 'connexion'
  if (waiting) open = 'verification'
  else if (signedIn) open = '(onglets)'
  return (
    <>
      <StatusBar style={SERVER || isExample(me.data) ? 'light' : 'auto'} />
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
          {/* « Voir un exemple » (#1913): its own swipe goes back a step. */}
          <Stack.Screen
            name="demo"
            options={{ animation: 'fade', gestureEnabled: false }}
          />
          {/* Over the whole app until « Continuer » or « Annuler l'import »
              (#1640): no swipe leaves it. */}
          <Stack.Screen
            name="importes"
            options={{ animation: 'fade', gestureEnabled: false }}
          />
          {/* The one whole page over a panel (#1845): the screen under it is
              seen until its picture covers it, and again as it goes. */}
          <Stack.Screen
            name="retour"
            options={{
              presentation: 'transparentModal',
              animation: 'none',
              gestureEnabled: false,
              contentStyle: { backgroundColor: 'transparent' },
            }}
          />
          {/* « Voir l’image » of « Où va l’argent » (#1552), full screen. */}
          <Stack.Screen name="schema" options={{ animation: 'fade' }} />
          {/* The code shown once is lost by leaving: no swipe closes it. */}
          <Stack.Screen
            name="cle-de-secours"
            options={{ animation: 'fade', gestureEnabled: false }}
          />
          {/* The admin's message (#1850): one key or the other leaves it. */}
          <Stack.Screen
            name="message"
            options={{ animation: 'fade', gestureEnabled: false }}
          />
          {PANELS.map((panel) => (
            <Stack.Screen
              key={panel.name}
              name={panel.name}
              options={panelOptions(theme, panel.height)}
            />
          ))}
        </Stack.Protected>
        <Stack.Protected guard={waiting} redirectTo={open}>
          <Stack.Screen name="verification" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={!me.data} redirectTo={open}>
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
          <Stack.Screen name="galerie/montant" options={panelOptions(theme)} />
          <Stack.Screen name="galerie/soldes" options={panelOptions(theme)} />
          <Stack.Screen
            name="galerie/fiche"
            options={panelOptions(theme, 0.6)}
          />
        </Stack.Protected>
      </Stack>
      {/* Nothing of the phone is the example account's (#1538). */}
      {signedIn && me.data && !isExample(me.data) && (
        <Listeners user={me.data} />
      )}
      <ScreenshotOffer />
    </>
  )
}
