import { DEMO_WIDTHS } from '@capi/shared/guided-demo'
import { DEMO_HAND } from '@capi/shared/guided-demo-play'
import type { DemoTarget } from '@capi/shared/guided-demo'
import { useEffect, useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'
import Animated, {
  cubicBezier,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { G, Path } from 'react-native-svg'
import { useTheme } from '#/lib/theme'
import { useLasts } from './motion'
import { useStage } from './use-stage'
import type { Box } from './use-stage'

/** Where it waits before its first gesture, as shares of the screen. */
const REST = { x: 0.62, y: 0.72 }
/** Each axis at its own pace: it goes on a light curve. */
const ACROSS = cubicBezier(0.6, 0, 0.25, 1)
const DOWN = cubicBezier(0.45, 0, 0.4, 1)
const RING = 60
const SHADE = '#0f172a'

/**
 * The finger: it goes from a place to the next, presses, and leaves once
 * there is only something to look at.
 */
export function Pointer({
  screen,
  spots,
}: {
  screen: RefObject<Box | null>
  spots: RefObject<Map<DemoTarget, Box>>
}) {
  const { play, scene, height } = useStage()
  const lasts = useLasts()
  const { glide, down, touches } = play
  const [at, setAt] = useState({
    x: DEMO_WIDTHS.phone * REST.x,
    y: height * REST.y,
  })
  useLayoutEffect(() => {
    const spot = glide && spots.current.get(glide.to)
    // As laid out: a panel still coming up is already at its place.
    if (spot && screen.current)
      spot.measureLayout(screen.current, (...[x, y, width, tall]) =>
        setAt({ x: x + width / 2, y: y + tall / 2 }),
      )
  }, [glide, screen, spots])
  const goes = (ease: typeof ACROSS) =>
    ({
      transitionProperty: 'transform',
      transitionDuration: lasts(glide?.ms ?? 0),
      transitionTimingFunction: glide?.steady ? 'linear' : ease,
    }) as const
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        opacity: scene.handless ? 0 : 1,
        transitionProperty: 'opacity',
        transitionDuration: 300,
      }}
    >
      <Animated.View
        style={{ transform: [{ translateX: at.x }], ...goes(ACROSS) }}
      >
        <Animated.View
          style={{ transform: [{ translateY: at.y }], ...goes(DOWN) }}
        >
          {touches > 0 && <Ring key={touches} />}
          <Hand down={down} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  )
}

/** The ring of a touch, which grows and goes. */
function Ring() {
  const theme = useTheme()
  const still = useReducedMotion()
  const gone = useSharedValue(still ? 1 : 0)
  useEffect(() => {
    gone.value = withTiming(1, {
      duration: 600,
      easing: Easing.out(Easing.quad),
    })
  }, [gone])
  const drawn = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - gone.value),
    transform: [{ scale: 0.2 + 1.05 * gone.value }],
  }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: -RING / 2,
          top: -RING / 2,
          width: RING,
          height: RING,
          borderRadius: RING / 2,
          backgroundColor: theme.primary,
        },
        drawn,
      ]}
    />
  )
}

function Hand({ down }: { down: boolean }) {
  const lasts = useLasts()
  const { path, folds, size, tip, fill, edge } = DEMO_HAND
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: -tip.x,
        top: -tip.y,
        transformOrigin: [tip.x, tip.y, 0],
        transform: [{ scale: down ? 0.86 : 1 }],
        transitionProperty: 'transform',
        transitionDuration: lasts(150),
      }}
    >
      <Svg
        width={size}
        height={size}
        viewBox="-1 -1 26 26"
        strokeLinecap="round"
        strokeLinejoin="round"
        stroke={edge}
      >
        {/* Its shadow, in its own shape. */}
        <G opacity={0.2} y={1.6} stroke={SHADE} fill={SHADE}>
          <Path d={path} strokeWidth={2} />
        </G>
        <Path d={path} fill={fill} strokeWidth={1.5} />
        <Path d={folds} fill="none" strokeWidth={1.3} />
      </Svg>
    </Animated.View>
  )
}
