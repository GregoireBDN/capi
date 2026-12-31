import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/**
 * Tabs of equal width across the page, the shown one on a white pill: what
 * the web's `SegmentedControl` draws, for a page that shows one of a few
 * lists (Catégories).
 */
export function Segments<TValue extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What is chosen, for VoiceOver. */
  label: string
  options: readonly { value: TValue; label: string }[]
  value: TValue
  onChange: (value: TValue) => void
}) {
  const theme = useTheme()
  // On dark the card is no lighter than the track: a step up, as the web's.
  const pill = theme.dark ? mix(theme.card, '#ffffff', 0.86) : theme.card
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        padding: 3,
        borderRadius: 22,
        backgroundColor: theme.control,
      }}
    >
      {options.map((option) => {
        const shown = option.value === value
        return (
          <Press
            key={option.value}
            sink={0.97}
            // 44 high with the track around it.
            hitSlop={{ top: 3, bottom: 3 }}
            accessibilityRole="radio"
            accessibilityState={{ checked: shown }}
            onPress={() => {
              if (shown) return
              haptic.choice()
              onChange(option.value)
            }}
            style={{
              flex: 1,
              minHeight: 38,
              borderRadius: 19,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: shown ? pill : 'transparent',
              boxShadow: shown ? '0 1px 4px rgba(15, 23, 42, 0.14)' : undefined,
            }}
          >
            <T
              size={16.5}
              weight={600}
              maxFontSizeMultiplier={TIGHT_TEXT}
              numberOfLines={1}
              color={shown ? theme.foreground : theme.muted}
            >
              {option.label}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
