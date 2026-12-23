import { RotateCw, WifiOff } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '../lib/theme'
import { Button } from './Button'
import { Disc } from './Disc'
import { T } from './T'

/** No answer from the server: on the phone, often Tailscale switched off. */
export function Offline({
  onRetry,
  busy,
}: {
  onRetry: () => void
  busy: boolean
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        gap: 18,
        padding: 32,
        backgroundColor: theme.background,
      }}
    >
      <Disc
        icon={WifiOff}
        color={theme.primary}
        base={theme.background}
        size={96}
        style={{ alignSelf: 'center' }}
      />
      <T size={26} weight={600} style={{ textAlign: 'center' }}>
        Capi ne répond pas
      </T>
      <T color={theme.muted} style={{ textAlign: 'center' }}>
        Tailscale est allumé ?
      </T>
      <Button label="Réessayer" icon={RotateCw} onPress={onRetry} busy={busy} />
    </View>
  )
}
