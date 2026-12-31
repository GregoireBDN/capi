import { Plus } from 'lucide-react-native'
import { useContext, useState } from 'react'
import { useWindowDimensions } from 'react-native'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { KEY, NARROW, during } from './head-places'
import { HeadStateContext } from './head-slot'

/** `AddPill`'s height, and where its « + » is from its left. */
const PILL = { high: 32, plus: 17.5 }

interface HeadAddProps {
  /** What it adds, for VoiceOver: « Ajouter une catégorie ». */
  label: string
  onPress: () => void
}

/**
 * « + Ajouter » at the end of the header's title: as the header folds it
 * closes into a round « + » beside the eye, and as big (the owner,
 * 2026-12-31: « peut juste être un plus en mode collapse »).
 */
export function HeadAdd(props: HeadAddProps) {
  const state = useContext(HeadStateContext)
  return state && <Closing {...props} fold={state.fold} folded={state.folded} />
}

function Closing({
  label,
  onPress,
  fold,
  folded,
}: HeadAddProps & { fold: SharedValue<number>; folded: boolean }) {
  const theme = useTheme()
  const wide = useWindowDimensions().width > NARROW
  const [width, setWidth] = useState(0)
  const ground = useAnimatedStyle(() => {
    const high = during(fold.value, [0, 1], [PILL.high, KEY])
    return {
      width: during(fold.value, [0, 1], [width, KEY]),
      height: high,
      top: (PILL.high - high) / 2,
    }
  })
  const plus = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: during(
          fold.value,
          [0, 1],
          [0, width - KEY / 2 - PILL.plus],
        ),
      },
    ],
  }))
  const word = useAnimatedStyle(() => ({
    opacity: during(fold.value, [0, 0.45], [1, 0]),
  }))
  return (
    <Press
      sink={0.94}
      accessibilityLabel={label}
      // 44 under the finger; closed, only where the « + » is.
      hitSlop={{
        top: 6,
        bottom: 6,
        right: 6,
        left: folded ? KEY - width : 6,
      }}
      onPress={onPress}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        height: PILL.high,
        gap: 3,
        paddingLeft: 9,
        paddingRight: wide ? 13 : 9,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            right: 0,
            borderRadius: KEY / 2,
            backgroundColor: theme.primary,
          },
          ground,
        ]}
      />
      <Animated.View style={plus}>
        <Plus size={17} color={theme.onPrimary} strokeWidth={2.6} />
      </Animated.View>
      {wide && (
        <Animated.View style={word}>
          <T
            size={16}
            weight={600}
            color={theme.onPrimary}
            allowFontScaling={false}
          >
            Ajouter
          </T>
        </Animated.View>
      )}
    </Press>
  )
}
