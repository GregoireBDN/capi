import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import Animated, {
  cubicBezier,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated'

export const OUT = cubicBezier(0.22, 1, 0.36, 1)

/** How long a change takes: none with reduced motion. */
export function useLasts() {
  const still = useReducedMotion()
  return (ms: number) => (still ? 0 : ms)
}

/** Something that arrives on the page, coming up a little. */
export function Pops({
  after = 0,
  children,
}: {
  after?: number
  children: ReactNode
}) {
  const still = useReducedMotion()
  return (
    <Animated.View
      entering={still ? undefined : FadeInDown.duration(380).delay(after)}
    >
      {children}
    </Animated.View>
  )
}

/** A part that makes its own room once it is `open`. */
export function Unfold({
  open,
  children,
}: {
  open: boolean
  children: ReactNode
}) {
  const [tall, setTall] = useState(0)
  const lasts = useLasts()
  return (
    <Animated.View
      style={{
        height: open ? tall : 0,
        opacity: open && tall > 0 ? 1 : 0,
        transitionProperty: ['height', 'opacity'],
        transitionDuration: lasts(380),
        transitionTimingFunction: OUT,
      }}
    >
      <View
        onLayout={({ nativeEvent }) => setTall(nativeEvent.layout.height)}
        style={{ position: 'absolute', left: 0, right: 0, top: 0 }}
      >
        {children}
      </View>
    </Animated.View>
  )
}

/** A figure that counts up to its value, from `from` or from itself. */
export function useCount(value: number, ms: number, from = value): number {
  const [shown, setShown] = useState(from)
  const still = useReducedMotion()
  useEffect(() => {
    let frame = 0
    let first: number | undefined
    let start: number | undefined
    const tick = (now: number) => {
      start ??= now
      const share = still ? 1 : Math.min((now - start) / ms, 1)
      setShown((at) => {
        first ??= at
        return Math.round(first + (value - first) * (1 - (1 - share) ** 3))
      })
      if (share < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, ms, still])
  return shown
}
