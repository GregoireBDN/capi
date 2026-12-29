import { useQuery } from '@tanstack/react-query'
import { Cloud, Dumbbell, Music, Tv } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { Circle, Path, Rect, Svg } from 'react-native-svg'
import type { AssistantExample } from '@capi/shared/ask-capi'
import {
  MOSAIC_BARS,
  MOSAIC_CURVE,
  MOSAIC_FACE,
  MOSAIC_FACES,
  MOSAIC_LEANS,
  MOSAIC_RAYS,
  MOSAIC_REACH,
  MOSAIC_RING,
  mosaicMarks,
} from '@capi/shared/ask-mosaic'
import { useCovering } from '#/lib/covering'
import { recurringQuery } from '#/lib/queries'
import { BRAND_PATHS } from '#/subscriptions/brand-paths.gen'
import { Hatch } from '#/ui/Hatch'
import { T } from '#/ui/T'
import { useArrival } from './use-arrival'

interface DrawingProps {
  wide: boolean
  /** White, or ink on the yellow. */
  color: string
  /** The tile's own colour. */
  ground: string
  /** The tile's width. */
  width: number
  /** What the words leave under them. */
  room: number
  /** How long before it starts, in milliseconds. */
  wait: number
}

function Bar({
  at,
  height,
  color,
  wait,
}: {
  at: number
  height: number
  color: string
  wait: number
}) {
  const come = useArrival(wait + at * 75)
  const grow = useAnimatedStyle(() => ({
    transform: [{ scaleY: come.value }],
  }))
  const underWay = at === MOSAIC_BARS.length - 1
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          height: `${height * 95}%`,
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
          overflow: 'hidden',
          transformOrigin: 'bottom',
          backgroundColor: underWay ? undefined : color,
        },
        grow,
      ]}
    >
      {underWay && <Hatch color={color} height={160} />}
    </Animated.View>
  )
}

function Bars({ wide, color, wait }: DrawingProps) {
  return (
    <View
      style={{
        position: 'absolute',
        right: 14,
        bottom: 0,
        left: wide ? undefined : 14,
        width: wide ? '46%' : undefined,
        height: wide ? '84%' : '44%',
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 6,
      }}
    >
      {MOSAIC_BARS.map((height, at) => (
        <Bar key={at} at={at} height={height} color={color} wait={wait} />
      ))}
    </View>
  )
}

const RING = 2 * Math.PI * 42
const Arc = Animated.createAnimatedComponent(Circle)

function Ring({ color, room, wait }: DrawingProps) {
  const size = Math.min(150, room + MOSAIC_REACH.ring)
  const come = useArrival(wait, 'slow')
  const drawn = useAnimatedProps(() => ({
    strokeDashoffset: RING * (1 - MOSAIC_RING * come.value),
  }))
  return (
    <View style={{ position: 'absolute', right: -14, bottom: size * -0.2 }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
        <Circle
          cx={50}
          cy={50}
          r={42}
          stroke="#ffffff"
          strokeOpacity={0.45}
          strokeWidth={15}
        />
        <Arc
          cx={50}
          cy={50}
          r={42}
          stroke={color}
          strokeWidth={15}
          strokeLinecap="round"
          strokeDasharray={RING}
          animatedProps={drawn}
          transform="rotate(-90 50 50)"
        />
      </Svg>
    </View>
  )
}

/** Nobody's subscription: what one may be, for who has none yet. */
const NO_MARKS = [
  { Icon: Tv, fill: '#14161c', ink: '#ffffff' },
  { Icon: Music, fill: '#8ff0c4', ink: '#14161c' },
  { Icon: Cloud, fill: '#ffffff', ink: '#14161c' },
  { Icon: Dumbbell, fill: '#ffd23c', ink: '#14161c' },
]

const OVERLAP = 7

function OneMark({
  at,
  size,
  fill,
  wait,
  children,
}: {
  at: number
  size: number
  fill: string
  wait: number
  children: ReactNode
}) {
  const come = useArrival(wait + at * 90)
  const roll = useAnimatedStyle(() => ({
    opacity: Math.min(1, come.value * 2),
    transform: [
      { translateX: (1 - come.value) * -90 },
      { rotate: `${MOSAIC_LEANS[at] - (1 - come.value) * 60}deg` },
      { scale: 0.4 + come.value * 0.6 },
    ],
  }))
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          // The next one is a little over it.
          marginRight: -OVERLAP,
          borderRadius: size * 0.3,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: fill,
        },
        roll,
      ]}
    >
      {children}
    </Animated.View>
  )
}

function Marks({ wide, width, room, wait }: DrawingProps) {
  const { data } = useQuery(recurringQuery)
  const covering = useCovering() !== null
  // Read already by the search: nothing flashes before the user's own.
  if (!data) return null
  const own = mosaicMarks(data)
  const size = wide
    ? 48
    : Math.min(52, (width - 26 + 3 * OVERLAP) / 4, room + MOSAIC_REACH.marks)
  const glyph = size * 0.56
  return (
    <View
      style={{
        position: 'absolute',
        left: wide ? undefined : 13,
        right: wide ? 16 + OVERLAP : undefined,
        bottom: 14,
        flexDirection: 'row',
      }}
    >
      {own.map(({ name, brand, fill, ink }, at) => (
        <OneMark key={name + at} at={at} size={size} fill={fill} wait={wait}>
          {brand ? (
            <Svg width={glyph} height={glyph} viewBox="0 0 24 24">
              <Path
                d={BRAND_PATHS[brand.slug]}
                fill={ink}
                opacity={covering ? 0 : 1}
              />
            </Svg>
          ) : (
            <T
              size={size * 0.62}
              weight="figure"
              color={ink}
              allowFontScaling={false}
            >
              {name.trim().charAt(0).toUpperCase()}
            </T>
          )}
        </OneMark>
      ))}
      {own.length === 0 &&
        NO_MARKS.map(({ Icon, fill, ink }, at) => (
          <OneMark key={fill} at={at} size={size} fill={fill} wait={wait}>
            <Icon size={glyph} color={ink} />
          </OneMark>
        ))}
    </View>
  )
}

function Curve({ wide, color, ground, room, wait }: DrawingProps) {
  const come = useArrival(wait, 'slow')
  // The tile's own colour slides away from over the curve.
  const uncover = useAnimatedStyle(() => ({ left: `${come.value * 101}%` }))
  const { width, height, line } = MOSAIC_CURVE
  return (
    <View
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: wide ? '60%' : '100%',
        height: wide ? '86%' : Math.min(104, room + MOSAIC_REACH.curve),
      }}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
      >
        <Path d={`${line}V${height}H0Z`} fill={color} fillOpacity={0.28} />
        <Path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth={6}
          vectorEffect="non-scaling-stroke"
        />
      </Svg>
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: -4,
            bottom: 0,
            right: 0,
            backgroundColor: ground,
          },
          uncover,
        ]}
      />
    </View>
  )
}

/** Looks left, looks right, blinks between the two. */
function useLook(at: number) {
  const still = useReducedMotion()
  const aside = useSharedValue(0)
  const open = useSharedValue(1)
  useEffect(() => {
    if (still) return
    const quick = { duration: 160 }
    const hold = (to: number, ms: number) =>
      withDelay(ms, withTiming(to, quick))
    aside.value = withDelay(
      1500 + at * 500,
      withRepeat(
        withSequence(hold(-5, 0), hold(5, 1300), hold(0, 1300), hold(0, 1200)),
        -1,
      ),
    )
    open.value = withDelay(
      1300 + at * 500,
      withRepeat(withSequence(hold(0.1, 0), hold(1, 0), hold(1, 4000)), -1),
    )
  }, [at, aside, open, still])
  return useAnimatedStyle(() => ({
    transform: [{ translateX: aside.value }, { scaleY: open.value }],
  }))
}

function Face({
  at,
  scale,
  wait,
}: {
  at: number
  scale: number
  wait: number
}) {
  const { color, x, top } = MOSAIC_FACES[at]
  const { width, eye, pupil, gap, down } = MOSAIC_FACE
  const come = useArrival(wait + at * 130)
  const peep = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - come.value) * 90 * scale }],
  }))
  const look = useLook(at)
  const wide = width * scale
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: x * scale - wide / 2,
          top: top * scale,
          width: wide,
          height: 200 * scale,
          borderRadius: wide / 2,
          backgroundColor: color,
          paddingTop: down * scale,
        },
        peep,
      ]}
    >
      <Animated.View
        style={[
          { flexDirection: 'row', justifyContent: 'center', gap: gap * scale },
          look,
        ]}
      >
        {[0, 1].map((side) => (
          <View
            key={side}
            style={{
              width: eye * scale,
              height: eye * scale,
              borderRadius: eye * scale,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#ffffff',
            }}
          >
            <View
              style={{
                width: pupil * scale,
                height: pupil * scale,
                borderRadius: pupil * scale,
                backgroundColor: '#14161c',
              }}
            />
          </View>
        ))}
      </Animated.View>
    </Animated.View>
  )
}

function Faces({ wide, width, room, wait }: DrawingProps) {
  const across = wide ? Math.min(180, width / 2) : width
  // Beside the words of a wide tile, under those of another.
  const scale = wide
    ? across / 180
    : Math.min(across / 180, (room + MOSAIC_REACH.faces) / 76)
  return (
    <View
      style={{
        position: 'absolute',
        // In the middle of a tile too low for them.
        right: (across - 180 * scale) / 2,
        bottom: 0,
        width: 180 * scale,
        height: 76 * scale,
      }}
    >
      {MOSAIC_FACES.map(({ color }, at) => (
        <Face key={color} at={at} scale={scale} wait={wait} />
      ))}
    </View>
  )
}

const RAYS = 136

function Rays({ wide, color }: DrawingProps) {
  const still = useReducedMotion()
  const turn = useSharedValue(0)
  useEffect(() => {
    if (still) return
    turn.value = withRepeat(
      withTiming(360, { duration: 16_000, easing: Easing.linear }),
      -1,
    )
  }, [still, turn])
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value}deg` }],
  }))
  return (
    <Animated.View
      style={[
        { position: 'absolute', right: -34, width: RAYS, height: RAYS },
        wide ? { top: '50%', marginTop: 15 - RAYS / 2 } : { bottom: -44 },
        spin,
      ]}
    >
      <Svg width={RAYS} height={RAYS} viewBox="0 0 100 100">
        {Array.from({ length: MOSAIC_RAYS }, (_, at) => (
          <Rect
            key={at}
            x={46.4}
            y={at % 2 ? 8 : 3}
            width={7.2}
            height={44}
            rx={3.6}
            fill={color}
            transform={`rotate(${(at * 360) / MOSAIC_RAYS} 50 50)`}
          />
        ))}
      </Svg>
    </Animated.View>
  )
}

const DRAWINGS: Record<
  AssistantExample['drawing'],
  (props: DrawingProps) => ReactNode
> = {
  bars: Bars,
  ring: Ring,
  marks: Marks,
  curve: Curve,
  faces: Faces,
  rays: Rays,
}

/** What a tile shows under its words. */
export function Drawing({
  of,
  ...props
}: DrawingProps & { of: AssistantExample['drawing'] }) {
  const Shape = DRAWINGS[of]
  return <Shape {...props} />
}
