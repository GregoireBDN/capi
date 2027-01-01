import type { LucideIcon } from 'lucide-react-native'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

const SIZE = 36

/** A small disc beside an answer; solid while what it does goes on. */
export function BesideKey({
  icon: Icon,
  label,
  on = false,
  onPress,
}: {
  icon: LucideIcon
  label: string
  on?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = on ? theme.onPrimary : theme.primary
  return (
    <Press
      sink={0.9}
      hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: on ? theme.primary : theme.band,
      }}
    >
      <Icon size={on ? 14 : 18} color={ink} fill={on ? ink : 'none'} />
    </Press>
  )
}
