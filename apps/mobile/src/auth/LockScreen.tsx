import { LockKeyholeOpen } from 'lucide-react-native'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { TextLink } from '#/ui/TextLink'
import { Wordmark } from '#/ui/Wordmark'

interface LockProps {
  onUnlock: () => void
  onSignOut: () => void
}

/** Over everything while Capi waits for Face ID, in the sign-in's blue. */
export function LockScreen(props: LockProps) {
  return (
    <SurfaceContext.Provider value="blue">
      <Lock {...props} />
    </SurfaceContext.Provider>
  )
}

function Lock({ onUnlock, onSignOut }: LockProps) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  return (
    <View
      accessibilityViewIsModal
      style={{
        position: 'absolute',
        inset: 0,
        backgroundColor: theme.background,
      }}
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Wordmark width={190} front />
      </View>
      <View
        style={{ gap: 6, paddingHorizontal: 24, paddingBottom: bottom + 24 }}
      >
        <Button
          icon={LockKeyholeOpen}
          label="Déverrouiller"
          onPress={onUnlock}
        />
        <TextLink label="Se déconnecter" onPress={onSignOut} />
      </View>
    </View>
  )
}
