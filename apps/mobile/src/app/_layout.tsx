import { focusManager, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack, usePathname } from 'expo-router'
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
  // Where a page that is not open now leads. Left to itself, the router of an
  // iPhone opens the page with the shortest name: `/oubli`, not the sign-in.
  let open = 'connexion'
  if (waiting) open = 'verification'
  else if (signedIn) open = '(onglets)'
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
          <Stack.Screen name="ajouter" options={panelOptions(theme)} />
          <Stack.Screen name="confirmer" options={panelOptions(theme)} />
          <Stack.Screen name="ouvrir" options={panelOptions(theme)} />
          <Stack.Screen name="personnaliser" options={panelOptions(theme)} />
          <Stack.Screen name="filtres" options={panelOptions(theme, 0.7)} />
          <Stack.Screen name="operation" options={panelOptions(theme)} />
          <Stack.Screen name="prevoir" options={panelOptions(theme)} />
          <Stack.Screen name="proposer" options={panelOptions(theme)} />
          <Stack.Screen name="hors-budget" options={panelOptions(theme, 0.7)} />
          <Stack.Screen name="ligne-commune" options={panelOptions(theme)} />
          <Stack.Screen
            name="budget-commun"
            options={panelOptions(theme, 0.6)}
          />
          <Stack.Screen name="chaque-mois" options={panelOptions(theme)} />
          <Stack.Screen name="matelas" options={panelOptions(theme, 0.7)} />
          <Stack.Screen name="avoir" options={panelOptions(theme)} />
          <Stack.Screen name="crypto-ajout" options={panelOptions(theme)} />
          <Stack.Screen name="cles" options={panelOptions(theme)} />
          <Stack.Screen name="jetons" options={panelOptions(theme)} />
          <Stack.Screen name="mouvements" options={panelOptions(theme)} />
          <Stack.Screen name="preciser" options={panelOptions(theme)} />
          <Stack.Screen name="de-cote" options={panelOptions(theme, 0.7)} />
          <Stack.Screen name="enveloppe" options={panelOptions(theme)} />
          <Stack.Screen
            name="nouvelle-enveloppe"
            options={panelOptions(theme)}
          />
          <Stack.Screen name="ligne-estimation" options={panelOptions(theme)} />
          <Stack.Screen name="marge" options={panelOptions(theme, 0.5)} />
          <Stack.Screen name="deplacer" options={panelOptions(theme)} />
          <Stack.Screen name="ranger" options={panelOptions(theme)} />
          <Stack.Screen
            name="mettre-de-cote"
            options={panelOptions(theme, 0.7)}
          />
          <Stack.Screen name="cle" options={panelOptions(theme)} />
          <Stack.Screen name="reduire" options={panelOptions(theme)} />
          <Stack.Screen name="regle" options={panelOptions(theme, 0.6)} />
          <Stack.Screen name="abonnement" options={panelOptions(theme)} />
          <Stack.Screen name="pas-suivi" options={panelOptions(theme, 0.7)} />
          <Stack.Screen name="offre" options={panelOptions(theme)} />
          <Stack.Screen name="part" options={panelOptions(theme)} />
          <Stack.Screen name="remboursement" options={panelOptions(theme)} />
          <Stack.Screen name="relier" options={panelOptions(theme)} />
          <Stack.Screen name="demander" options={panelOptions(theme)} />
          <Stack.Screen name="contact" options={panelOptions(theme)} />
          <Stack.Screen name="solde" options={panelOptions(theme)} />
          <Stack.Screen name="compte" options={panelOptions(theme)} />
          <Stack.Screen name="soldes" options={panelOptions(theme, 0.7)} />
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
          <Stack.Screen
            name="galerie/fiche"
            options={panelOptions(theme, 0.6)}
          />
        </Stack.Protected>
      </Stack>
    </>
  )
}
