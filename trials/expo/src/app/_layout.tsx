import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { queryClient, useMe } from '../lib/queries'
import { useTheme } from '../lib/theme'
import { Offline } from '../ui/Offline'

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
  if (!fonts || me.isPending)
    return <View style={{ flex: 1, backgroundColor: theme.background }} />
  if (me.data === undefined)
    return <Offline onRetry={() => void me.refetch()} busy={me.isFetching} />
  const signedIn = me.data !== null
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
          {/* The iPhone's own half panel: its grabber, its spring, a swipe
              down closes it. */}
          <Stack.Screen
            name="ajouter"
            options={{
              presentation: 'formSheet',
              sheetAllowedDetents: [0.92],
              sheetGrabberVisible: true,
              sheetCornerRadius: 34,
              contentStyle: { backgroundColor: theme.panel, flex: 1 },
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="connexion" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </>
  )
}
