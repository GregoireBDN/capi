import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import {
  Appearance,
  Image,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import type { ViewInstance } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { captureRef, releaseCapture } from 'react-native-view-shot'
import { applyTheme } from '#/lib/device'
import type { ThemeChoice } from '#/lib/device'
import { useCovering } from '#/lib/covering'

/** A place on the screen. */
export interface Place {
  x: number
  y: number
}

const FLOOD_MS = 700
/** The screen is drawn again in its other colours. */
const DRAWN_MS = 120
/** A picture that does not come: the theme changes without it. */
const PATIENCE_MS = 800
/** The circle starts as big as the sun. */
const FIRST_RADIUS = 27

const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

let flood: ((theme: ThemeChoice, from: Place) => Promise<void>) | null = null

/**
 * Draws the app in `theme`: its new colours open as a circle from `from`, as
 * `lib/iris.ts` does on the web (#1858). With reduced motion, or if the
 * phone cannot take its picture, they just change.
 */
export async function drawTheme(theme: ThemeChoice, from: Place) {
  if (flood) await flood(theme, from)
  else applyTheme(theme)
}

interface Pictures {
  before: string
  after?: string
  from: Place
}

/**
 * The app under its flood: the screen as it was covers it while it changes
 * colours, then the screen as it is opens over that in a circle. Both are
 * pictures of the app alone, deleted at the end.
 */
export function ThemeFlood({ children }: { children: ReactNode }) {
  const app = useRef<ViewInstance>(null)
  const still = useReducedMotion()
  const { shown, loaded, grown, run } = usePictures(app)
  // A tester's picture (#1687) shows the covered app, never these.
  const covering = useCovering()
  useEffect(() => {
    // The browser build does not change colours by itself.
    if (still || Platform.OS === 'web') return
    flood = run
    return () => {
      flood = null
    }
  }, [still, run])
  return (
    <View style={{ flex: 1 }}>
      <View ref={app} collapsable={false} style={{ flex: 1 }}>
        {children}
      </View>
      {shown && !covering && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Image
            source={{ uri: shown.before }}
            fadeDuration={0}
            onLoad={loaded}
            style={StyleSheet.absoluteFill}
          />
          {shown.after && (
            <Opening
              uri={shown.after}
              from={shown.from}
              grown={grown}
              onLoad={loaded}
            />
          )}
        </View>
      )}
    </View>
  )
}

function usePictures(app: RefObject<ViewInstance | null>) {
  const [shown, setShown] = useState<Pictures | null>(null)
  const grown = useSharedValue(0)
  const [tools] = useState(() => {
    const waiting = { loaded: () => {} }
    /** Shows a picture, and waits until the phone has drawn it. */
    const show = async (pictures: Pictures) => {
      const drawn = new Promise<void>((done) => (waiting.loaded = done))
      setShown(pictures)
      await Promise.race([drawn, pause(PATIENCE_MS)])
    }
    const shoot = () =>
      Promise.race([
        captureRef(app, { format: 'jpg', quality: 0.95, result: 'tmpfile' }),
        pause(PATIENCE_MS).then(() => Promise.reject(new Error('late'))),
      ])
    const run = async (theme: ThemeChoice, from: Place) => {
      const taken: string[] = []
      const look = Appearance.getColorScheme()
      try {
        const before = await shoot()
        taken.push(before)
        await show({ before, from })
        applyTheme(theme)
        await pause(DRAWN_MS)
        if (Appearance.getColorScheme() === look) return
        const after = await shoot()
        taken.push(after)
        grown.value = 0
        await show({ before, after, from })
        grown.value = withTiming(1, {
          duration: FLOOD_MS,
          easing: Easing.bezier(0.6, 0, 0.2, 1),
        })
        await pause(FLOOD_MS)
      } catch {
        applyTheme(theme)
      } finally {
        setShown(null)
        taken.forEach(releaseCapture)
      }
    }
    return { loaded: () => waiting.loaded(), run }
  })
  return { shown, grown, ...tools }
}

/** The new screen in a circle: it grows, what is in it stays in place. */
function Opening({
  uri,
  from,
  grown,
  onLoad,
}: {
  uri: string
  from: Place
  grown: SharedValue<number>
  onLoad: () => void
}) {
  const { width, height } = useWindowDimensions()
  // To the farthest corner.
  const radius = Math.hypot(
    Math.max(from.x, width - from.x),
    Math.max(from.y, height - from.y),
  )
  const first = FIRST_RADIUS / radius
  const circle = useAnimatedStyle(() => ({
    transform: [{ scale: first + (1 - first) * grown.value }],
  }))
  const screen = useAnimatedStyle(() => ({
    transform: [{ scale: 1 / (first + (1 - first) * grown.value) }],
  }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: from.x - radius,
          top: from.y - radius,
          width: 2 * radius,
          height: 2 * radius,
          borderRadius: radius,
          overflow: 'hidden',
        },
        circle,
      ]}
    >
      <Animated.Image
        source={{ uri }}
        fadeDuration={0}
        onLoad={onLoad}
        style={[
          {
            position: 'absolute',
            left: radius - from.x,
            top: radius - from.y,
            width,
            height,
            transformOrigin: [from.x, from.y, 0],
          },
          screen,
        ]}
      />
    </Animated.View>
  )
}
