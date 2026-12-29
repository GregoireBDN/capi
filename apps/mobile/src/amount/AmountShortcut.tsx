import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

export interface Shortcut {
  /** « Tout ajouter », « Comme le mois dernier · 900 € ». */
  label: string
  /** For VoiceOver, when the label is short of words. */
  name?: string
  disabled?: boolean
  onPress: () => void
}

/**
 * The small pale key under a money panel's figure (#1631): types an amount
 * already known (all there is, last month's). The web's `AmountShortcut`.
 */
export function AmountShortcut({ label, name, disabled, onPress }: Shortcut) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingBottom: 12 }}>
      <Press
        hitSlop={5}
        disabled={disabled}
        accessibilityLabel={name ?? label}
        accessibilityState={{ disabled }}
        onPress={() => {
          haptic.key()
          onPress()
        }}
        style={{
          minHeight: 36,
          borderRadius: 18,
          paddingHorizontal: 16,
          paddingVertical: 6,
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
          backgroundColor: mix(theme.primary, theme.card, 0.1),
        }}
      >
        <T
          size={16}
          weight={600}
          color={theme.primary}
          maxFontSizeMultiplier={TIGHT_TEXT}
          tabular
        >
          {label}
        </T>
      </Press>
    </View>
  )
}
