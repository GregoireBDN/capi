import { FEEDBACK_TAB, tabScene } from '@capi/shared/feedback-tab'
import { MessageCircleWarning } from 'lucide-react-native'
import { Platform, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, { G, Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { T } from './T'

const AnimatedPath = Animated.createAnimatedComponent(Path)

/** Room for the drop at its longest and its two hollows. */
const ROOM = { width: 170, height: 110 }
const HALF = FEEDBACK_TAB.icon / 2
const LINE = 22

/**
 * The testers' drop (#1845), its middle on the right edge of what holds it,
 * drawn from `@capi/shared/feedback-tab` as on the web. `open`: 0 asleep, 1
 * stretched into « Un retour ». In a drawing, `fill` and `ink` are its own.
 */
export function FeedbackDrop({
  open,
  fill,
  ink,
}: {
  open: SharedValue<number>
  fill?: string
  ink?: string
}) {
  const theme = useTheme()
  const back = fill ?? theme.primary
  const front = ink ?? theme.onPrimary
  const drop = useAnimatedProps(() => ({ d: tabScene(open.value).path }))
  const icon = useAnimatedStyle(() => {
    const { x, scale } = tabScene(open.value).icon
    return { transform: [{ translateX: x - HALF }, { scale }] }
  })
  const label = useAnimatedStyle(() => {
    const { x, opacity } = tabScene(open.value).label
    return { opacity, transform: [{ translateX: x }] }
  })
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', right: 0, top: 0, width: 0, height: 0 }}
    >
      <View
        style={[
          { position: 'absolute', left: -ROOM.width, top: -ROOM.height / 2 },
          !fill &&
            Platform.OS === 'ios' && [
              styles.shadow,
              { shadowColor: theme.primary },
            ],
        ]}
      >
        <Svg width={ROOM.width} height={ROOM.height}>
          <G transform={`translate(${ROOM.width} ${ROOM.height / 2})`}>
            <AnimatedPath
              d={tabScene(0).path}
              animatedProps={drop}
              fill={back}
            />
          </G>
        </Svg>
      </View>
      <Animated.View
        style={[{ position: 'absolute', left: 0, top: -HALF }, icon]}
      >
        <MessageCircleWarning
          size={FEEDBACK_TAB.icon}
          color={front}
          strokeWidth={2.1}
        />
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', left: 0, top: -LINE / 2, width: 90 },
          label,
        ]}
      >
        <T
          size={FEEDBACK_TAB.text}
          weight={600}
          color={front}
          numberOfLines={1}
          allowFontScaling={false}
          style={{ lineHeight: LINE }}
        >
          {FEEDBACK_TAB.label}
        </T>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  shadow: {
    shadowOpacity: 0.42,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 5 },
  },
})
