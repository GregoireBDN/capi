import { Eye, EyeOff } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

/** Shown or hidden: an eye, open in the primary colour, crossed out greyed. */
export function EyeKey({
  name,
  shown,
  onChange,
}: {
  name: string
  shown: boolean
  onChange: (shown: boolean) => void
}) {
  const theme = useTheme()
  const Icon = shown ? Eye : EyeOff
  return (
    <Press
      sink={0.9}
      accessibilityRole="switch"
      accessibilityLabel={`Afficher ${name}`}
      accessibilityState={{ checked: shown }}
      onPress={() => {
        haptic.key()
        onChange(!shown)
      }}
      style={{
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={22} color={shown ? theme.primary : theme.muted} />
    </Press>
  )
}
