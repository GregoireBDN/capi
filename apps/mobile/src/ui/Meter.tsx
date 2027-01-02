import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { shareOf } from '#/lib/chart'
import { mix, PALE, useTheme } from '#/lib/theme'

const GLIDE = { duration: 700, easing: Easing.bezier(0.22, 1, 0.36, 1) }

/** A width gliding to its new share. */
function useGlide(share: number, least = 0) {
  const level = useSharedValue(share)
  useEffect(() => {
    level.value = withTiming(share, GLIDE)
  }, [share, level])
  return useAnimatedStyle(() => ({
    width: `${Math.max(level.value, least) * 100}%`,
  }))
}

interface MeterProps {
  /** How far the bar goes, on the scale of `max`. */
  value: number
  max: number
  /** The primary without one. */
  color?: string
  /** What is measured, for VoiceOver; without it the row says the figures. */
  label?: string
  /** « reste 182 € », read after the label. */
  valueText?: string
}

const accessible = ({ label, valueText }: MeterProps) =>
  label
    ? {
        accessible: true,
        accessibilityRole: 'progressbar' as const,
        accessibilityLabel: label,
        accessibilityValue: valueText ? { text: valueText } : undefined,
      }
    : { accessibilityElementsHidden: true }

/** The one bar: a value towards its maximum, what is to come pale. */
export function Meter({
  coming = 0,
  height = 9,
  ...props
}: MeterProps & {
  /** Still to come, on the scale of `max`, right after the fill. */
  coming?: number
  height?: number
}) {
  const theme = useTheme()
  const { value, max } = props
  const color = props.color ?? theme.primary
  const filled = shareOf(value, max)
  const fill = useGlide(filled)
  const next = useGlide(Math.min(shareOf(coming, max), 1 - filled))
  const joined = coming > 0
  return (
    <View {...accessible(props)} style={{ height }}>
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          overflow: 'hidden',
          borderRadius: height / 2,
          backgroundColor: theme.track,
        }}
      >
        <Animated.View
          style={[
            {
              borderRadius: height / 2,
              borderTopRightRadius: joined ? 0 : height / 2,
              borderBottomRightRadius: joined ? 0 : height / 2,
              backgroundColor: color,
            },
            fill,
          ]}
        />
        {joined && (
          <Animated.View
            style={[
              {
                backgroundColor: color,
                opacity: PALE,
                borderTopRightRadius: height / 2,
                borderBottomRightRadius: height / 2,
              },
              next,
            ]}
          />
        )}
      </View>
    </View>
  )
}

/** The narrowest fill of a row: its icon's round end. */
const LEAST = 0.14

/** The same bar behind a whole row, which gives it its rounding. */
export function MeterBackdrop({
  radius,
  flat = false,
  ...props
}: MeterProps & {
  radius: number
  /** A paler fill, on a page kept calm (Crypto, #2006): the web's `flat`. */
  flat?: boolean
}) {
  const theme = useTheme()
  const { value, max } = props
  const fill = useGlide(shareOf(value, max), LEAST)
  const vivid = theme.dark ? 0.5 : 0.55
  const pale = theme.dark ? 0.28 : 0.22
  return (
    <View
      {...accessible(props)}
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
        borderRadius: radius,
        overflow: 'hidden',
      }}
    >
      <Animated.View
        style={[
          {
            height: '100%',
            borderRadius: radius,
            backgroundColor: mix(
              props.color ?? theme.primary,
              theme.card,
              flat ? pale : vivid,
            ),
          },
          fill,
        ]}
      />
    </View>
  )
}
