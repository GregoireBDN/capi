import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack, usePathname } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useWindowDimensions, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { GALLERY } from '#/lib/gallery'
import { queryClient, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { MONTHS_HEIGHT } from '#/ui/ask-month'
import { LoadError } from '#/ui/LoadError'
import { panelOptions, TALL } from '#/ui/Sheet'

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <Screens />
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}

function Screens() {
  const theme = useTheme()
  const me = useMe()
  const [fonts] = useFonts({
    'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
    'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
    'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
    'InstrumentSans-Bold': require('../../assets/fonts/InstrumentSans-Bold.ttf'),
    'InstrumentSans-Figure': require('../../assets/fonts/InstrumentSans-Figure.ttf'),
  })
  const { height } = useWindowDimensions()
  // The gallery is looked at without a server.
  const inGallery = usePathname().startsWith('/galerie') && GALLERY
  if (!fonts || (me.isPending && !inGallery))
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  if (me.data === undefined && !inGallery)
    return (
      <LoadError
        error={me.error}
        onRetry={() => void me.refetch()}
        busy={me.isFetching}
      />
    )
  const signedIn = Boolean(me.data)
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="index" />
          <Stack.Screen name="ajouter" options={panelOptions(theme)} />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="connexion" options={{ animation: 'fade' }} />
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
