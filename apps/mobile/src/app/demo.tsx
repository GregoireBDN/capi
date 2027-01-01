import { router } from 'expo-router'
import { View } from 'react-native'
import { GuidedDemo } from '#/demo'
import { useTheme } from '#/lib/theme'
import { BlueContext } from '#/welcome/ink'

/**
 * « Voir un exemple » (#1913): Capi shown gesture by gesture, in the
 * welcome's blue, and back to its first screen.
 */
export default function DemoScreen() {
  const theme = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.primary }}>
      <BlueContext value={true}>
        <GuidedDemo onLeave={() => router.dismissTo('/bienvenue')} />
      </BlueContext>
    </View>
  )
}
