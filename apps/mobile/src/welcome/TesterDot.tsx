import { NAME_A, NAME_C, NAME_I, NAME_P } from '@capi/shared/brand'
import {
  DOT_ROOM,
  FIRST_SCENE,
  HIDDEN_AMOUNT,
  NAME_AT,
  PADLOCK,
  WAY,
  drift,
  sceneAt,
  stillScene,
  wayPath,
} from '@capi/shared/tester-dot'
import type { DotScene } from '@capi/shared/tester-dot'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import Svg, {
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg'
import { T } from '#/ui/T'
import { useInk } from './ink'

const AnimatedPath = Animated.createAnimatedComponent(Path)

/** The dot is drawn at its largest, then made smaller: its edge stays clean. */
const LARGEST = 128

type Scene = SharedValue<DotScene>

/** Where the scene's room falls in the room given: as large as fits, centred. */
interface Fit {
  scale: number
  left: number
  top: number
  width: number
  height: number
}

/**
 * The dot of Capi's « i » above what a tester reads (#1693): the act of the
 * screen, drawn from `@capi/shared/tester-dot` as on the web. Each act
 * starts from where the one before was left. With reduced motion, one still
 * picture an act.
 */
export function TesterDot({ act }: { act: number }) {
  const [room, setRoom] = useState({ width: 0, height: 0 })
  const scene = useScene(act)
  const scale = Math.min(
    room.width / DOT_ROOM.width,
    room.height / DOT_ROOM.height,
  )
  const fit: Fit = {
    ...room,
    scale,
    left: (room.width - DOT_ROOM.width * scale) / 2,
    top: (room.height - DOT_ROOM.height * scale) / 2,
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) =>
        setRoom({ width: layout.width, height: layout.height })
      }
    >
      {scale > 0 && (
        <>
          <Name scene={scene} act={act} fit={fit} />
          <Way scene={scene} act={act} fit={fit} />
          <Amount scene={scene} fit={fit} />
          <Dot scene={scene} fit={fit} />
          <Lock scene={scene} fit={fit} />
        </>
      )}
    </View>
  )
}

/** The scene as time goes by, counted again from 0 at each act. */
function useScene(act: number): Scene {
  const still = useReducedMotion()
  const scene = useSharedValue<DotScene>(FIRST_SCENE)
  const from = useSharedValue<DotScene>(FIRST_SCENE)
  const played = useSharedValue(-1)
  const began = useSharedValue(0)
  const { setActive } = useFrameCallback(({ timestamp }) => {
    if (played.value !== act) {
      played.value = act
      began.value = timestamp
      from.value = scene.value
    }
    scene.value = sceneAt(act, timestamp - began.value, from.value)
  }, false)
  useEffect(() => {
    if (still) scene.value = stillScene(act)
    setActive(!still)
    return () => setActive(false)
  }, [still, act, scene, setActive])
  return scene
}

/** A part drawn over the whole room, in the scene's own figures. */
function Layer({
  fit,
  style,
  children,
}: {
  fit: Fit
  style: ReturnType<typeof useAnimatedStyle>
  children: ReactNode
}) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={fit.width} height={fit.height}>
        <G transform={`translate(${fit.left} ${fit.top}) scale(${fit.scale})`}>
          {children}
        </G>
      </Svg>
    </Animated.View>
  )
}

function Name({ scene, act, fit }: { scene: Scene; act: number; fit: Fit }) {
  const ink = useInk()
  const style = useAnimatedStyle(() => ({
    opacity: scene.value.name,
    transform: [{ translateY: drift(scene.value.name, act > 0) * fit.scale }],
  }))
  return (
    <Layer fit={fit} style={style}>
      <Path
        d={NAME_C + NAME_A + NAME_P + NAME_I}
        fill={ink.text}
        transform={`translate(${NAME_AT.x} ${NAME_AT.y}) scale(${NAME_AT.scale})`}
      />
    </Layer>
  )
}

function Way({ scene, act, fit }: { scene: Scene; act: number; fit: Fit }) {
  const ink = useInk()
  const style = useAnimatedStyle(() => ({
    opacity: scene.value.way,
    transform: [{ translateY: drift(scene.value.way, act > 1) * fit.scale }],
  }))
  const line = useAnimatedProps(() => ({ d: wayPath(scene.value) }))
  return (
    <Layer fit={fit} style={style}>
      <Defs>
        <LinearGradient
          id="tester-way"
          gradientUnits="userSpaceOnUse"
          x1={WAY.from - WAY.fade}
          x2={WAY.to + WAY.fade}
          y1={0}
          y2={0}
        >
          <Stop offset={0} stopColor={ink.text} stopOpacity={0} />
          <Stop offset={0.18} stopColor={ink.text} />
          <Stop offset={0.82} stopColor={ink.text} />
          <Stop offset={1} stopColor={ink.text} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <AnimatedPath
        d={wayPath(FIRST_SCENE)}
        animatedProps={line}
        fill="none"
        stroke="url(#tester-way)"
        strokeWidth={WAY.stroke}
        strokeLinejoin="round"
      />
    </Layer>
  )
}

function Amount({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const size = HIDDEN_AMOUNT.size * fit.scale
  const style = useAnimatedStyle(() => ({ opacity: scene.value.amount }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          // The figures stand on their foot: 0.95 em under the line's top.
          top: fit.top + HIDDEN_AMOUNT.foot * fit.scale - size * 0.95,
        },
        style,
      ]}
    >
      <T
        size={size}
        weight="figure"
        color={ink.text}
        allowFontScaling={false}
        numberOfLines={1}
        style={{ textAlign: 'center', lineHeight: size * 1.2 }}
      >
        {HIDDEN_AMOUNT.text}
      </T>
    </Animated.View>
  )
}

function Dot({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const radius = LARGEST * fit.scale
  const style = useAnimatedStyle(() => {
    const { x, y, r, sx, sy } = scene.value
    return {
      transform: [
        { translateX: fit.left + x * fit.scale - radius },
        { translateY: fit.top + y * fit.scale - radius },
        { scaleX: (r / LARGEST) * sx },
        { scaleY: (r / LARGEST) * sy },
      ],
    }
  })
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width: radius * 2,
          height: radius * 2,
          borderRadius: radius,
          backgroundColor: ink.text,
        },
        style,
      ]}
    />
  )
}

function Lock({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const { body, shackle, stroke } = PADLOCK
  const seen = useAnimatedStyle(() => ({ opacity: scene.value.lock }))
  const snap = useAnimatedStyle(() => ({
    opacity: scene.value.lock,
    transform: [{ translateY: -13 * (1 - scene.value.shut) * fit.scale }],
  }))
  return (
    <>
      <Layer fit={fit} style={snap}>
        <Path
          d={shackle}
          fill="none"
          stroke={ink.page}
          strokeWidth={stroke}
          strokeLinecap="round"
        />
      </Layer>
      <Layer fit={fit} style={seen}>
        <Rect
          x={body.x}
          y={body.y}
          width={body.width}
          height={body.height}
          rx={body.radius}
          fill={ink.page}
        />
      </Layer>
    </>
  )
}
