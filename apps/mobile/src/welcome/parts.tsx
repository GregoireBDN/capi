import { Check, RefreshCw } from 'lucide-react-native'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { useInk } from './ink'

export { Key, PickRow, Title, Way } from '#/steps/parts'

/** One thing Capi found, or is still looking for: a white card of a line. */
export function FoundLine({
  done = true,
  children,
}: {
  done?: boolean
  children: string
}) {
  const theme = useTheme()
  return (
    <Card
      style={{
        minHeight: 60,
        borderRadius: 22,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
      }}
    >
      <Disc
        icon={done ? Check : RefreshCw}
        color={done ? theme.good : theme.primary}
      />
      <T size={19} weight={500} color={done ? undefined : theme.muted}>
        {children}
      </T>
    </Card>
  )
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const SIZE = 150
const STROKE = 15
const RADIUS = (SIZE - STROKE) / 2
const LENGTH = 2 * Math.PI * RADIUS

/** How far the reading is, as a ring around its figure. */
export function Ring({ share }: { share: number }) {
  const ink = useInk()
  const still = useReducedMotion()
  const drawn = useSharedValue(still ? share : 0)
  useEffect(() => {
    drawn.value = still
      ? share
      : withTiming(share, {
          duration: 700,
          easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        })
  }, [share, still, drawn])
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: LENGTH * (1 - drawn.value),
  }))
  const percent = `${Math.round(share * 100)}\u00a0%`
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Lecture du relevé, ${percent}`}
      style={{
        width: SIZE,
        height: SIZE,
        alignSelf: 'center',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={SIZE}
        height={SIZE}
        style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}
      >
        <Circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={ink.track}
          strokeWidth={STROKE}
          fill="none"
        />
        <AnimatedCircle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          stroke={ink.text}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          animatedProps={arc}
          fill="none"
        />
      </Svg>
      <T size={30} weight="figure" color={ink.text} maxFontSizeMultiplier={1}>
        {percent}
      </T>
    </View>
  )
}
