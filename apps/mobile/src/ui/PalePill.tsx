import type { LucideIcon } from 'lucide-react-native'
import { ChevronRight } from 'lucide-react-native'
import { ActivityIndicator } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const pillColours = (
  theme: ReturnType<typeof useTheme>,
  { full, grey }: { full: boolean; grey: boolean },
) => {
  if (full) return { ink: theme.onPrimary, ground: theme.primary }
  if (grey) return { ink: theme.foreground, ground: theme.fill }
  return { ink: theme.primary, ground: theme.band }
}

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
  full = false,
  grey = false,
  more = false,
  onPress,
}: {
  icon?: LucideIcon
  word?: string
  /** What it does, for VoiceOver: « Ajouter un budget ». */
  label: string
  disabled?: boolean
  busy?: boolean
  /** In full blue: what adds (`AddPill`). */
  full?: boolean
  /** In grey: a quiet key beside one that adds (« Déplacer »). */
  grey?: boolean
  /** It opens a list: a › after its word. */
  more?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const off = disabled || busy
  const { ink, ground } = pillColours(theme, { full, grey })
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
        paddingRight: word && !more ? 13 : 9,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        opacity: disabled ? 0.4 : 1,
        backgroundColor: ground,
      }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={ink} />
      ) : (
        Icon && <Icon size={17} color={ink} strokeWidth={2.6} />
      )}
      {word && (
        <T size={16} weight={600} color={ink} allowFontScaling={false}>
          {word}
        </T>
      )}
      {more && <ChevronRight size={17} color={ink} strokeWidth={2.4} />}
    </Press>
  )
}
