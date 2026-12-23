import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { ink, pale, useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

const SQUARE = 46
const DOT = 13

/** One page of the Menu: its icon in its colour, its name. */
export function NavTile({
  icon: Icon,
  label,
  tone,
  dot,
  onPress,
}: {
  icon: LucideIcon
  label: string
  tone: Tone
  /** Something waits there: a green dot, and what it means for VoiceOver. */
  dot?: string
  onPress: () => void
}) {
  const theme = useTheme()
  const color = theme[tone]
  return (
    <Press
      onPress={onPress}
      accessibilityLabel={dot ? `${label}, ${dot}` : label}
      style={{
        flexGrow: 1,
        minHeight: 112,
        paddingHorizontal: 8,
        paddingVertical: 14,
        gap: 9,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radii.card,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          width: SQUARE,
          height: SQUARE,
          borderRadius: 14,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(color, theme.card, theme),
        }}
      >
        <Icon size={23} color={ink(color, theme)} />
        {dot && (
          <View
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              width: DOT,
              height: DOT,
              borderRadius: DOT / 2,
              borderWidth: 2,
              borderColor: theme.card,
              backgroundColor: theme.chart3,
            }}
          />
        )}
      </View>
      <T
        size={17}
        weight={500}
        numberOfLines={2}
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ textAlign: 'center' }}
      >
        {label}
      </T>
    </Press>
  )
}
