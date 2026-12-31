import {
  SKY_HEIGHT,
  SKY_STOPS,
  skyAtX,
  skyHeld,
  skyPlace,
  skyRun,
  skyStop,
  skyThemeAt,
} from '@capi/shared/theme-sky'
import { useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import type { ViewInstance } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import {
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import type { ThemeChoice } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import type { Place } from '#/nav/ThemeFlood'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { SkyDrawing } from './SkyDrawing'

const SPRING = { mass: 1, stiffness: 120, damping: 17 }
/** How far ahead its speed carries the body once let go, in seconds. */
const THROW = 0.12
/** The spring has all but reached its stop. */
const LANDS_MS = 440

/** Where the sun or the moon will rest, and in how long. */
export interface Landing {
  from: Place
  inMs: number
}

/**
 * Compte › Apparence (the owner's « Le ciel à faire glisser », 2026-12-31,
 * #1858): the sun is pushed along its path, night falls, it becomes the
 * moon. A tap on the sky or on a word does the same. The words are what
 * VoiceOver reads.
 */
export function SkyPicker({
  value,
  onChange,
}: {
  value: ThemeChoice
  onChange: (value: ThemeChoice, landing: Landing) => void
}) {
  const theme = useTheme()
  const still = useReducedMotion()
  const box = useRef<ViewInstance>(null)
  const [width, setWidth] = useState(0)
  const at = useSharedValue(skyStop(value))

  const choose = (own: ThemeChoice, speed = 0) => {
    const stop = skyStop(own)
    const near = Math.abs(stop - at.value) < 0.04
    at.value = still ? stop : withSpring(stop, { ...SPRING, velocity: speed })
    if (own === value) return
    const { x, y } = skyPlace(stop, width)
    box.current?.measureInWindow((left, top) =>
      onChange(own, {
        from: { x: left + x, y: top + y },
        inMs: near || still ? 0 : LANDS_MS,
      }),
    )
  }
  // The gesture is made once; it calls the latest `choose`.
  const latest = useRef(choose)
  latest.current = choose
  const gesture = useMemo(() => pushing(at, width, latest), [at, width])

  return (
    <View>
      <View
        ref={box}
        collapsable={false}
        style={{
          height: SKY_HEIGHT,
          borderRadius: radii.card,
          boxShadow: theme.shadow,
        }}
      >
        <GestureDetector gesture={gesture}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
            style={{ flex: 1, borderRadius: radii.card, overflow: 'hidden' }}
          >
            {width > 0 && <SkyDrawing at={at} width={width} />}
          </View>
        </GestureDetector>
      </View>
      <Words
        value={value}
        onPick={(own) => {
          haptic.choice()
          choose(own)
        }}
      />
    </View>
  )
}

/** Along the sky, the body follows the finger; up and down still scrolls. */
function pushing(
  at: { value: number },
  width: number,
  choose: { current: (theme: ThemeChoice, speed?: number) => void },
) {
  const run = skyRun(width) || 1
  // An object: a gesture's functions each keep their own copy of a `let`.
  const held = { from: 0, at: 0 }
  const push = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart(() => {
      held.from = at.value
      held.at = held.from
    })
    .onUpdate(({ translationX }) => {
      const now = skyHeld(held.from + translationX / run)
      if (skyThemeAt(now) !== skyThemeAt(held.at)) haptic.choice()
      held.at = now
      at.value = now
    })
    .onEnd(({ velocityX }) => {
      const speed = velocityX / run
      choose.current(skyThemeAt(held.at + speed * THROW), speed)
    })
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd(({ x }, done) => {
      if (!done) return
      haptic.choice()
      choose.current(skyThemeAt(skyAtX(x, width)))
    })
  return Gesture.Race(push, tap)
}

function Words({
  value,
  onPick,
}: {
  value: ThemeChoice
  onPick: (value: ThemeChoice) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: 'row', marginTop: 4 }}
    >
      {SKY_STOPS.map((stop) => {
        const chosen = stop.value === value
        return (
          <Press
            key={stop.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            accessibilityLabel={stop.label}
            onPress={() => {
              if (!chosen) onPick(stop.value)
            }}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <T
              size={16.5}
              weight={chosen ? 700 : 500}
              color={chosen ? theme.foreground : theme.muted}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {stop.label}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
