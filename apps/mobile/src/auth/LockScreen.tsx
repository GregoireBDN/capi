import { LockKeyholeOpen } from 'lucide-react-native'
import { View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { TextLink } from '#/ui/TextLink'
import { Wordmark } from '#/ui/Wordmark'
import { Lights } from './AuthFrame'

/** Over everything while Capi waits for Face ID. */
export function LockScreen({
  onUnlock,
  onSignOut,
}: {
  onUnlock: () => void
  onSignOut: () => void
}) {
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
      <Lights />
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
