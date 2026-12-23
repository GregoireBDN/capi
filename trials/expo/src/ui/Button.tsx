import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { useTheme } from '../lib/theme'
import { Press } from './Press'
import { T } from './T'

export function Button({
  label,
  icon: Icon,
  onPress,
  busy = false,
  quiet = false,
}: {
  label: string
  icon?: LucideIcon
  onPress: () => void
  busy?: boolean
  quiet?: boolean
}) {
  const theme = useTheme()
  const color = quiet ? theme.primary : theme.onPrimary
  return (
    <Press
      disabled={busy}
      accessibilityState={{ busy }}
      onPress={onPress}
      style={{
        height: 54,
        borderRadius: 27,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: quiet ? theme.fill : theme.primary,
      }}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {Icon && <Icon size={20} color={color} />}
          <T weight={600} color={color}>
            {label}
          </T>
        </>
      )}
    </Press>
  )
}
