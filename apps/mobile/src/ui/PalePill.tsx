import type { LucideIcon } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

/**
 * A small pale blue key at the end of a card or level with a section's
 * title: « + Ajouter », « Renouveler ». Without a `word`, the icon alone.
 */
export function PalePill({
  icon: Icon,
  word,
  label,
  disabled = false,
  busy = false,
  onPress,
}: {
  icon?: LucideIcon
  word?: string
  /** What it does, for VoiceOver: « Ajouter un budget ». */
  label: string
  disabled?: boolean
  busy?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const off = disabled || busy
  return (
    <Press
      sink={0.94}
      disabled={off}
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      // 32 points drawn, 44 under the finger.
      hitSlop={6}
      onPress={onPress}
      style={{
        height: 32,
        gap: 3,
        paddingLeft: Icon ? 9 : 13,
        paddingRight: word ? 13 : 9,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: disabled ? 0.4 : 1,
        backgroundColor: theme.band,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme.primary} />
      ) : (
        Icon && <Icon size={17} color={theme.primary} strokeWidth={2.6} />
      )}
      {word && (
        <T
          size={16}
          weight={600}
          color={theme.primary}
          allowFontScaling={false}
        >
          {word}
        </T>
      )}
    </Press>
  )
}
