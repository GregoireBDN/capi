import { Mic } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { MIC } from '@capi/shared/dictation'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import type { Dictation } from './use-dictation'

const KEY = 44
const DISC = 36
const ICON = 21

/** The field's microphone: blue, with a halo, for as long as it listens. */
export function MicKey({ listens, toggle }: Dictation) {
  const theme = useTheme()
  const beside = (KEY - ICON) / 2
  return (
    <Press
      sink={0.9}
      accessibilityLabel={listens ? MIC.stop : MIC.start}
      accessibilityState={{ selected: listens }}
      onPress={() => {
        haptic.key()
        toggle()
      }}
      style={{
        width: KEY,
        height: KEY,
        // As far from the words and the arrow as a bare icon.
        marginLeft: -beside,
        marginRight: -beside + 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {listens && <Halo />}
      <View
        style={{
          width: DISC,
          height: DISC,
          borderRadius: DISC / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: listens ? `${theme.primary}26` : undefined,
        }}
      >
        <Mic size={ICON} color={listens ? theme.primary : theme.muted} />
      </View>
    </Press>
  )
}

function Halo() {
  const theme = useTheme()
  const still = useReducedMotion()
  const wave = useSharedValue(0)
  useEffect(() => {
    if (still) return
    wave.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }),
      -1,
    )
    return () => cancelAnimation(wave)
  }, [still, wave])
  const style = useAnimatedStyle(() => ({
    opacity: 0.3 * (1 - wave.value),
    transform: [{ scale: 1 + 0.5 * wave.value }],
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: DISC,
          height: DISC,
          borderRadius: DISC / 2,
          backgroundColor: theme.primary,
        },
        still ? { opacity: 0 } : style,
      ]}
    />
  )
}
