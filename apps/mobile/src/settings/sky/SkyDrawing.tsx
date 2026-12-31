import {
  SKY_CLOUD,
  SKY_COLORS,
  SKY_DRIFT,
  SKY_FADES,
  SKY_HEIGHT,
  SKY_HILLS,
  SKY_STARS,
  skyClouds,
  skyHill,
  skyPath,
} from '@capi/shared/theme-sky'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Polyline,
  Rect,
  Stop,
  Svg,
} from 'react-native-svg'
import { SkyBody } from './SkyBody'

/**
 * The sky's picture. Each part that comes, leaves or moves is a layer of its
 * own over the day: the drawings never change, the phone only moves them.
 */
export function SkyDrawing({
  at,
  width,
}: {
  at: SharedValue<number>
  width: number
}) {
  return (
    <>
      <Hour hour="day" width={width} />
      <Fading part="dusk" at={at}>
        <Hour hour="dusk" width={width} />
      </Fading>
      <Fading part="night" at={at}>
        <Hour hour="night" width={width} />
      </Fading>
      <Fading part="stars" at={at}>
        <Svg width={width} height={SKY_HEIGHT}>
          {SKY_STARS.map(([x, y, r]) => (
            <Circle
              key={x}
              cx={x * width}
              cy={y * SKY_HEIGHT}
              r={r}
              fill={SKY_COLORS.light}
            />
          ))}
        </Svg>
      </Fading>
      <Svg width={width} height={SKY_HEIGHT} style={StyleSheet.absoluteFill}>
        <Polyline
          points={skyPath(width)}
          fill="none"
          stroke={SKY_COLORS.light}
          strokeOpacity={0.5}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray={[0.1, 9]}
        />
      </Svg>
      <Clouds at={at} width={width} />
      <SkyBody at={at} width={width} />
      <Hills time="day" width={width} />
      <Fading part="hills" at={at}>
        <Hills time="night" width={width} />
      </Fading>
    </>
  )
}

function Fading({
  part,
  at,
  children,
}: {
  part: Exclude<keyof typeof SKY_FADES, 'clouds'>
  at: SharedValue<number>
  children: ReactNode
}) {
  const range = [...SKY_FADES[part]]
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, range, [0, 1], Extrapolation.CLAMP),
  }))
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      {children}
    </Animated.View>
  )
}

function Hour({
  hour,
  width,
}: {
  hour: 'day' | 'dusk' | 'night'
  width: number
}) {
  const id = useId()
  return (
    <Svg width={width} height={SKY_HEIGHT} style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={SKY_COLORS[hour][0]} />
          <Stop offset="1" stopColor={SKY_COLORS[hour][1]} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={SKY_HEIGHT} fill={`url(#${id})`} />
    </Svg>
  )
}

function Hills({ time, width }: { time: 'day' | 'night'; width: number }) {
  return (
    <Svg width={width} height={SKY_HEIGHT} style={StyleSheet.absoluteFill}>
      {SKY_HILLS.map((hill) => (
        <Path key={hill.top} d={skyHill(hill, width)} fill={hill[time]} />
      ))}
    </Svg>
  )
}

/** They leave to the right as the day ends. */
function Clouds({ at, width }: { at: SharedValue<number>; width: number }) {
  const [gone, whole] = SKY_FADES.clouds
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(at.value, [whole, gone], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateX: at.value * SKY_DRIFT }],
  }))
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={width} height={SKY_HEIGHT}>
        {skyClouds(width).map(({ x, y, scale }) => (
          <G key={scale} transform={`translate(${x} ${y}) scale(${scale})`}>
            <Path d={SKY_CLOUD} fill={SKY_COLORS.light} />
          </G>
        ))}
      </Svg>
    </Animated.View>
  )
}
