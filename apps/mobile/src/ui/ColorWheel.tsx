import {
  hueAt,
  hueName,
  turned,
  WHEEL_TONES,
  wheelArcs,
  wheelColor,
  wheelPoint,
  wheelSpot,
} from '@capi/shared/color-wheel'
import type { WheelSpot } from '@capi/shared/color-wheel'
import { Check } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { memo, useMemo, useRef } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Svg, { Path } from 'react-native-svg'
import { haptic } from '#/lib/haptics'
import { Press } from './Press'

const SIZE = 300
/** What the panel and the card keep on each side. */
const SIDES = 2 * (18 + 16)
const RING = 46
const KNOB = 58
/** VoiceOver turns the wheel by this much. */
const TURN = 15
const TONE = 46

/** The rainbow ring: as wide as half its size, a full disc. */
export const RainbowRing = memo(function RainbowRing({
  size,
  width,
}: {
  size: number
  width: number
}) {
  const arcs = useMemo(() => wheelArcs(size, width), [size, width])
  return (
    <Svg width={size} height={size}>
      {arcs.map(({ path, color }) => (
        <Path
          key={path}
          d={path}
          stroke={color}
          strokeWidth={width}
          fill="none"
        />
      ))}
    </Svg>
  )
})

/** Follows a finger from where it lands, in any direction. */
function useTurning(
  size: number,
  spot: WheelSpot,
  onTurn: (hue: number) => void,
) {
  // The gesture is made once; it reads what the last render gave.
  const now = useRef({ size, spot, onTurn })
  now.current = { size, spot, onTurn }
  return useMemo(() => {
    const follow = ({ x, y }: { x: number; y: number }) => {
      const { size: side, spot: from, onTurn: turn } = now.current
      const hue = hueAt(x, y, side)
      if (hue === from.hue) return
      if (hueName(hue) !== hueName(from.hue)) haptic.choice()
      turn(hue)
    }
    // At once, or the panel would take the finger and slide down.
    return Gesture.Pan()
      .runOnJS(true)
      .minDistance(0)
      .onBegin(follow)
      .onUpdate(follow)
  }, [])
}

/**
 * Any colour (#1519, the owner's « La roue »): a finger turns round the
 * wheel, the icon in its middle takes the colour, six tones under it make it
 * lighter or deeper. The web's `ColorWheel`.
 */
export function ColorWheel({
  value,
  icon: Icon,
  onChange,
}: {
  /** Kept as it is until the wheel is touched, even off the wheel. */
  value: string
  icon: LucideIcon
  onChange: (color: string) => void
}) {
  const size = Math.min(SIZE, useWindowDimensions().width - SIDES)
  // A colour does not say its hue to the degree: the finger's own is kept.
  const last = useRef<{ color: string; spot: WheelSpot }>(null)
  const spot =
    last.current?.color === value ? last.current.spot : wheelSpot(value)
  const go = (next: WheelSpot) => {
    const color = wheelColor(next)
    last.current = { color, spot: next }
    onChange(color)
  }
  const turn = (hue: number) => go({ ...spot, hue: turned(hue) })
  const gesture = useTurning(size, spot, turn)
  const knob = wheelPoint(spot.hue, (size - RING) / 2, size)
  const middle = size - 2 * RING - 84
  return (
    <View style={{ gap: 24 }}>
      <GestureDetector gesture={gesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Couleur"
          accessibilityValue={{ text: hueName(spot.hue) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => {
            haptic.choice()
            turn(
              spot.hue +
                (nativeEvent.actionName === 'increment' ? TURN : -TURN),
            )
          }}
          style={{
            width: size,
            height: size,
            alignSelf: 'center',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ position: 'absolute' }}>
            <RainbowRing size={size} width={RING} />
          </View>
          <View
            style={{
              width: middle,
              height: middle,
              borderRadius: middle / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: value,
            }}
          >
            <Icon size={middle * 0.43} color="#ffffff" strokeWidth={1.8} />
          </View>
          <View
            style={{
              position: 'absolute',
              left: knob.x - KNOB / 2,
              top: knob.y - KNOB / 2,
              width: KNOB,
              height: KNOB,
              borderRadius: KNOB / 2,
              borderWidth: 5,
              borderColor: '#ffffff',
              backgroundColor: value,
              boxShadow: '0px 4px 14px rgba(0, 0, 0, 0.28)',
            }}
          />
        </View>
      </GestureDetector>
      <Tones
        size={Math.min(TONE, size / WHEEL_TONES.length)}
        spot={spot}
        onPick={(tone) => go({ ...spot, tone })}
      />
    </View>
  )
}

/** The hue from the lightest to the deepest, one ringed. */
function Tones({
  size,
  spot,
  onPick,
}: {
  /** Of one of them, its ring included. */
  size: number
  spot: WheelSpot
  onPick: (tone: number) => void
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Clair ou foncé"
      style={{ flexDirection: 'row', justifyContent: 'space-between' }}
    >
      {WHEEL_TONES.map((label, tone) => {
        const color = wheelColor({ hue: spot.hue, tone })
        const chosen = tone === spot.tone
        return (
          <Press
            key={label}
            sink={0.9}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: chosen }}
            onPress={() => {
              haptic.choice()
              onPick(tone)
            }}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2.5,
              borderColor: chosen ? color : 'transparent',
            }}
          >
            <View
              style={{
                width: size - 11,
                height: size - 11,
                borderRadius: size / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color,
              }}
            >
              {chosen && <Check size={17} color="#ffffff" strokeWidth={3} />}
            </View>
          </Press>
        )
      })}
    </View>
  )
}
