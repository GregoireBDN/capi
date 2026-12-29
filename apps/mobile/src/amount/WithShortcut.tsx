import { SHORTCUT_SIZE, shortcutWidth } from '@capi/shared/amount-shortcut'
import type { AmountShortcut } from '@capi/shared/amount-shortcut'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

const HEIGHT = 46
const PADDING = 16
/** The panel's, the card's and the key's own margins, both sides. */
const AROUND = 60 + 2 * PADDING
const SETTLE = { mass: 0.4, stiffness: 420, damping: 14 }

/**
 * The big figure (`children`) and, right under it, the one key that fills it
 * (#1632, the owner's « pastille »): « Prendre le maximum : 900 € ». The
 * figure swells as it changes; the key is filled once the figure is the one
 * it put. The web's `WithShortcut`.
 */
export function WithShortcut({
  shortcut,
  onPress,
  bar,
  children,
}: {
  /** null, the figure alone. */
  shortcut: AmountShortcut | null
  onPress: (cents: number) => void
  /** Under the two: what the figure means (`FigureBar`). */
  bar?: ReactNode
  children: ReactNode
}) {
  const scale = useSharedValue(1)
  const popped = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))
  const press = () => {
    if (!shortcut) return
    haptic.key()
    onPress(shortcut.cents)
    scale.value = withSequence(
      withTiming(1.08, { duration: 110 }),
      withSpring(1, SETTLE),
    )
  }
  return (
    <>
      <Animated.View style={popped}>{children}</Animated.View>
      {shortcut && <Key {...shortcut} onPress={press} />}
      {bar && <View style={{ marginVertical: 6 }}>{bar}</View>}
    </>
  )
}

function Key({
  label,
  on,
  disabled,
  onPress,
}: AmountShortcut & { onPress: () => void }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  return (
    <View style={{ alignItems: 'center', paddingBottom: 10 }}>
      <Press
        disabled={disabled}
        accessibilityLabel={label}
        accessibilityState={{ disabled, selected: on }}
        onPress={onPress}
        style={{
          minHeight: HEIGHT,
          borderRadius: HEIGHT / 2,
          paddingHorizontal: PADDING,
          paddingVertical: 4,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
          backgroundColor: on
            ? theme.primary
            : mix(theme.primary, theme.card, 0.14),
          boxShadow: theme.shadow,
        }}
      >
        <T
          // One line: smaller on a narrow phone, never on two.
          size={Math.min(
            SHORTCUT_SIZE,
            (width - AROUND) / shortcutWidth(label),
          )}
          weight={600}
          color={on ? theme.onPrimary : theme.primary}
          maxFontSizeMultiplier={TIGHT_TEXT}
          tabular
          style={{ textAlign: 'center' }}
        >
          {label}
        </T>
      </Press>
    </View>
  )
}
