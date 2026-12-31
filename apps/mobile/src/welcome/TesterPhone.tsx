import { PHONE, PHONE_SHEET, THANKS, drift } from '@capi/shared/tester-dot'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated'
import { Path, Rect } from 'react-native-svg'
import { FeedbackDrop } from '#/ui/FeedbackDrop'
import { T } from '#/ui/T'
import { useInk } from './ink'
import { Layer } from './scene-layer'
import type { Fit, Scene } from './scene-layer'

const { stroke, tab } = PHONE
/** The screen itself, reaching a little under the outline. */
const INSET = stroke / 2 - 1

/**
 * The small phone of the fourth act (#1845), as on the web: an outline, the
 * testers' tab on its edge, and the panel « Un retour » it opens.
 */
export function TesterPhone({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const seen = useAnimatedStyle(() => ({
    opacity: scene.value.phone,
    transform: [{ translateY: drift(scene.value.phone, false) * fit.scale }],
  }))
  const open = useDerivedValue(() => scene.value.tab)
  return (
    <>
      <Layer fit={fit} style={seen}>
        <Rect
          x={PHONE.x}
          y={PHONE.y}
          width={PHONE.width}
          height={PHONE.height}
          rx={PHONE.radius}
          fill="none"
          stroke={ink.text}
          strokeWidth={stroke}
        />
        {PHONE.lines.map(({ y, width, height }) => (
          <Rect
            key={y}
            x={PHONE.linesAt}
            y={y}
            width={width}
            height={height}
            rx={height / 2}
            fill={ink.text}
            opacity={0.3}
          />
        ))}
      </Layer>
      <Animated.View style={[StyleSheet.absoluteFill, seen]}>
        <View
          style={{
            position: 'absolute',
            left: fit.left + tab.x * fit.scale,
            top: fit.top + tab.y * fit.scale,
            width: 0,
            height: 0,
            transform: [{ scale: tab.scale * fit.scale }],
          }}
        >
          <FeedbackDrop open={open} fill={ink.text} ink={ink.page} />
        </View>
        <Sheet scene={scene} fit={fit} />
      </Animated.View>
    </>
  )
}

/** The panel in the phone's screen, which cuts it round. */
function Sheet({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const { scale } = fit
  const { height, radius, pad, picture, text, textSize, key } = PHONE_SHEET
  const up = useAnimatedStyle(() => ({
    transform: [{ translateY: height * scale * (1 - scene.value.sheet) }],
  }))
  return (
    <View
      style={{
        position: 'absolute',
        left: fit.left + (PHONE.x + INSET) * scale,
        top: fit.top + (PHONE.y + INSET) * scale,
        width: (PHONE.width - 2 * INSET) * scale,
        height: (PHONE.height - 2 * INSET) * scale,
        borderRadius: (PHONE.radius - INSET) * scale,
        overflow: 'hidden',
        justifyContent: 'flex-end',
      }}
    >
      <Animated.View
        style={[
          {
            height: height * scale,
            padding: pad * scale,
            gap: 14 * scale,
            borderTopLeftRadius: radius * scale,
            borderTopRightRadius: radius * scale,
            backgroundColor: ink.text,
          },
          up,
        ]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12 * scale,
          }}
        >
          <View
            style={{
              width: picture.width * scale,
              height: picture.height * scale,
              borderRadius: picture.radius * scale,
              backgroundColor: ink.page,
              opacity: 0.2,
            }}
          />
          <Words size={textSize * scale} color={ink.page}>
            {text.join('\n')}
          </Words>
        </View>
        <View
          style={{
            height: key.height * scale,
            borderRadius: (key.height / 2) * scale,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: ink.page,
          }}
        >
          <Words size={key.size * scale} color={ink.text}>
            {key.label}
          </Words>
        </View>
      </Animated.View>
    </View>
  )
}

/** Words of the picture: as large as it, whatever the phone's text size. */
function Words({
  size,
  color,
  children,
}: {
  size: number
  color: string
  children: string
}) {
  return (
    <T
      size={size}
      weight={600}
      color={color}
      allowFontScaling={false}
      style={{ lineHeight: size * 1.25 }}
    >
      {children}
    </T>
  )
}

/** « C'est envoyé », over the dot. */
export function TesterThanks({ scene, fit }: { scene: Scene; fit: Fit }) {
  const ink = useInk()
  const style = useAnimatedStyle(() => ({ opacity: scene.value.sent }))
  return (
    <Layer fit={fit} style={style}>
      <Path
        d={THANKS.path}
        fill="none"
        stroke={ink.page}
        strokeWidth={THANKS.stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Layer>
  )
}
