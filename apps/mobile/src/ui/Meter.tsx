import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { shareOf } from '#/lib/chart'
import { mix, useTheme } from '#/lib/theme'
import { Hatch } from './Hatch'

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
  /** A landmark across the bar, as a share of it (0.8). */
  mark?: number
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

/** The one bar: a value towards its maximum, what is to come hatched. */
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
  const { value, max, mark } = props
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
                overflow: 'hidden',
                borderTopRightRadius: height / 2,
                borderBottomRightRadius: height / 2,
              },
              next,
            ]}
          >
            <Hatch color={color} height={height} />
          </Animated.View>
        )}
      </View>
      {mark !== undefined && (
        <View
          style={{
            position: 'absolute',
            left: `${shareOf(mark, 1) * 100}%`,
            top: -2,
            bottom: -2,
            width: 2,
            marginLeft: -1,
            borderRadius: 1,
            backgroundColor: theme.foreground,
            opacity: 0.55,
          }}
        />
      )}
    </View>
  )
}

/** The narrowest fill of a row: its icon's round end. */
const LEAST = 0.14

/** The same bar behind a whole row, which gives it its rounding. */
export function MeterBackdrop({
  radius,
  ...props
}: MeterProps & { radius: number }) {
  const theme = useTheme()
  const { value, max, mark } = props
  const fill = useGlide(shareOf(value, max), LEAST)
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
              theme.dark ? 0.5 : 0.55,
            ),
          },
          fill,
        ]}
      />
      {mark !== undefined && (
        <View
          style={{
            position: 'absolute',
            left: `${shareOf(mark, 1) * 100}%`,
            bottom: 0,
            width: 2,
            height: 8,
            borderTopLeftRadius: 1,
            borderTopRightRadius: 1,
            backgroundColor: theme.foreground,
            opacity: 0.35,
          }}
        />
      )}
    </View>
  )
}
