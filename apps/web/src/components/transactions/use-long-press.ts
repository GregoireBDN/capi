import { useEffect, useRef } from 'react'
import type { MouseEvent, PointerEvent } from 'react'

/** How long a finger or the pointer stays down before it is a long press. */
const LONG_PRESS_MS = 500
/** A press that moves further than this is a scroll, not a long press. */
const MOVE_TOLERANCE_PX = 10

/**
 * A long press on an element (a finger held on a row): `handlers` go on the
 * element, and `consume()` tells the click that ends a long press from a
 * real click (true once, then false again).
 */
export function useLongPress(onLongPress: (() => void) | undefined) {
  const timer = useRef<number | undefined>(undefined)
  const fired = useRef(false)
  const origin = useRef({ x: 0, y: 0 })
  const clear = () => window.clearTimeout(timer.current)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function consume(): boolean {
    const was = fired.current
    fired.current = false
    return was
  }
  return {
    consume,
    handlers: {
      onPointerDown: (event: PointerEvent) => {
        // A phone may send no click after a long press: a new press starts
        // afresh, so the next tap is never swallowed.
        fired.current = false
        clear()
        if (!onLongPress) return
        origin.current = { x: event.clientX, y: event.clientY }
        timer.current = window.setTimeout(() => {
          fired.current = true
          onLongPress()
        }, LONG_PRESS_MS)
      },
      onPointerMove: (event: PointerEvent) => {
        const moved = Math.hypot(
          event.clientX - origin.current.x,
          event.clientY - origin.current.y,
        )
        if (moved > MOVE_TOLERANCE_PX) clear()
      },
      onPointerUp: clear,
      onPointerLeave: clear,
      onPointerCancel: clear,
      // A phone's own long-press menu, once the press selected the row.
      onContextMenu: (event: MouseEvent) => {
        if (fired.current) event.preventDefault()
      },
    },
  }
}
