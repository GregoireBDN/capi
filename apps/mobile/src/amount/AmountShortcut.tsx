import { ArrowUpToLine } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

export interface Shortcut {
  /** « Tout ajouter : 6 913,63 € », « Comme le mois dernier : 900 € ». */
  label: string
  icon?: LucideIcon
  disabled?: boolean
  onPress: () => void
}

/**
 * The key under a money panel's figure (#1631): types an amount already known
 * (all there is, last month's), which it says. The pale blue of the − and +
 * keys, an icon and a shadow: it reads as a key. The web's `AmountShortcut`.
 */
export function AmountShortcut({
  label,
  icon: Icon = ArrowUpToLine,
  disabled,
  onPress,
}: Shortcut) {
  const theme = useTheme()
  return (
    <View style={{ alignItems: 'center', paddingBottom: 10 }}>
      <Press
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        onPress={() => {
          haptic.key()
          onPress()
        }}
        style={{
          minHeight: 46,
          borderRadius: 23,
          paddingHorizontal: 18,
          paddingVertical: 4,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 9,
          opacity: disabled ? 0.4 : 1,
          backgroundColor: mix(theme.primary, theme.card, 0.14),
          boxShadow: theme.shadow,
        }}
      >
        <Icon size={19} color={theme.primary} />
        <T
          size={17}
          weight={600}
          color={theme.primary}
          maxFontSizeMultiplier={TIGHT_TEXT}
          tabular
          style={{ flexShrink: 1, textAlign: 'center' }}
        >
          {label}
        </T>
      </Press>
    </View>
  )
}
