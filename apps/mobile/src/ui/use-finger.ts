import { useMemo, useRef } from 'react'
import { Gesture } from 'react-native-gesture-handler'
import { haptic } from '#/lib/haptics'

/** Held this long, a still finger marks its place too. */
const HOLD_MS = 160

/**
 * A finger along a chart: `onActive` gets the place under it, with a tick at
 * each, then null once let go. Up and down still scrolls the page.
 *
 * `at` must keep its identity between renders (`useCallback`).
 */
export function useFinger(
  at: (x: number) => number,
  onActive: (index: number | null) => void,
) {
  const held = useRef<number | null>(null)
  const tell = useRef(onActive)
  tell.current = onActive
  return useMemo(() => {
    const move = (x: number) => {
      const next = at(x)
      if (next === held.current) return
      held.current = next
      haptic.choice()
      tell.current(next)
    }
    const follow = () =>
      Gesture.Pan()
        .runOnJS(true)
        .onStart((event) => move(event.x))
        .onUpdate((event) => move(event.x))
        .onFinalize((_event, started) => {
          if (!started && held.current === null) return
          held.current = null
          tell.current(null)
        })
    return Gesture.Race(
      follow().activeOffsetX([-6, 6]).failOffsetY([-12, 12]),
      follow().activateAfterLongPress(HOLD_MS),
    )
  }, [at])
}

/** The same for VoiceOver: swiping up and down goes from place to place. */
export function adjustable(
  shown: number,
  count: number,
  onActive: (index: number) => void,
) {
  return {
    accessible: true,
    accessibilityRole: 'adjustable' as const,
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
    onAccessibilityAction: (event: { nativeEvent: { actionName: string } }) => {
      const step = event.nativeEvent.actionName === 'increment' ? 1 : -1
      onActive(Math.min(count - 1, Math.max(0, shown + step)))
    },
  }
}
