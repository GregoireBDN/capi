import type { AmountSign } from '@capi/shared/amounts'
import { Minus, Plus } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'

const DISC = 42
const PAD = 4
const GAP = 6
const SPRING = { mass: 0.5, stiffness: 320, damping: 22 }

/** Its width: `MoneyFigure` leaves as much on the other side. */
export const SIGN_WIDTH = DISC + 2 * PAD

/**
 * One key beside a balance, which may be below zero (#1635): « + » over « − »,
 * a blue disc on the one in effect. A tap slides it to the other, a second
 * tap back. The decimal keyboard has no minus. The web's `SignSwitch`.
 */
export function SignSwitch({
  sign,
  onTurn,
}: {
  sign: AmountSign
  onTurn: (sign: AmountSign) => void
}) {
  const theme = useTheme()
  const out = sign === 'out'
  const place = useSharedValue(out ? 1 : 0)
  useEffect(() => {
    place.value = withSpring(out ? 1 : 0, SPRING)
  }, [out, place])
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateY: place.value * (DISC + GAP) }],
  }))
  return (
    <Press
      sink={0.94}
      accessibilityRole="switch"
      accessibilityLabel="À découvert"
      accessibilityState={{ checked: out }}
      onPress={() => {
        haptic.choice()
        onTurn(out ? 'in' : 'out')
      }}
      style={{
        width: SIGN_WIDTH,
        padding: PAD,
        gap: GAP,
        borderRadius: SIGN_WIDTH / 2,
        backgroundColor: theme.band,
      }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: PAD,
            left: PAD,
            width: DISC,
            height: DISC,
            borderRadius: DISC / 2,
            backgroundColor: theme.primary,
          },
          slide,
        ]}
      />
      {[Plus, Minus].map((Icon, index) => (
        <View
          key={index}
          style={{
            width: DISC,
            height: DISC,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon
            size={22}
            strokeWidth={2.8}
            color={out === (index === 1) ? theme.onPrimary : theme.primary}
          />
        </View>
      ))}
    </Press>
  )
}
