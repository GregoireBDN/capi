import { ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { ink, pale, useTheme } from '#/lib/theme'
import type { Tone } from '#/lib/theme'
import { Card } from './Card'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

const SQUARE = 40
const DOT = 13

/**
 * One page of the Menu: its icon in its colour, then its name, in a card of
 * its own (#1584: rows, never two columns of tiles nor one block).
 */
export function NavRow({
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
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        onPress={onPress}
        accessibilityLabel={dot ? `${label}, ${dot}` : label}
        style={{
          minHeight: 60,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <View
          style={{
            width: SQUARE,
            height: SQUARE,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pale(color, theme.card, theme),
          }}
        >
          <Icon size={20} color={ink(color, theme)} />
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
          weight={500}
          numberOfLines={2}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flex: 1 }}
        >
          {label}
        </T>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}
