import { Plus } from 'lucide-react-native'
import { useWindowDimensions } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

/** A phone this narrow gets the « + » alone. */
const NARROW = 360

/**
 * « + Ajouter », level with a section's title or at the end of a card; the
 * « + » alone on a small phone, where the name needs the room.
 */
export function AddPill({
  label,
  disabled = false,
  onPress,
}: {
  /** What it adds, for VoiceOver: « Ajouter un budget ». */
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const wide = width > NARROW
  return (
    <Press
      sink={0.94}
      disabled={disabled}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      // 32 points drawn, 44 under the finger.
      hitSlop={6}
      onPress={onPress}
      style={{
        height: 32,
        gap: 3,
        paddingLeft: 9,
        paddingRight: wide ? 13 : 9,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: disabled ? 0.4 : 1,
        backgroundColor: theme.band,
      }}
    >
      <Plus size={17} color={theme.primary} strokeWidth={2.6} />
      {wide && (
        <T
          size={16}
          weight={600}
          color={theme.primary}
          allowFontScaling={false}
        >
          Ajouter
        </T>
      )}
    </Press>
  )
}
