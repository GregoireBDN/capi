import type {
  FocusEventHandler,
  KeyboardEventHandler,
  PointerEvent,
  PointerEventHandler,
} from 'react'

interface TouchHandlers {
  onPointerDown: PointerEventHandler<HTMLElement>
  onPointerMove: PointerEventHandler<HTMLElement>
  onPointerUp: PointerEventHandler<HTMLElement>
  onPointerCancel: PointerEventHandler<HTMLElement>
  onPointerLeave: PointerEventHandler<HTMLElement>
  onBlur: FocusEventHandler<HTMLElement>
  onKeyDown: KeyboardEventHandler<HTMLElement>
}

/**
 * A pointer along a chart: `onActive` gets the place under it, then null
 * once let go; the arrow keys go from place to place, Escape lets go.
 */
export function touchIndex({
  last,
  shown,
  at,
  onActive,
}: {
  /** The last place. */
  last: number
  /** The one the arrow keys leave from. */
  shown: number
  /** The place at a share (0 to 1) of the width. */
  at: (share: number) => number
  onActive: (index: number | null) => void
}): TouchHandlers {
  const within = (index: number) => Math.min(last, Math.max(0, index))
  const under = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return within(at((event.clientX - box.left) / (box.width || 1)))
  }
  return {
    onPointerDown: (event) => onActive(under(event)),
    onPointerMove: (event) => {
      if (event.pointerType === 'mouse' || event.buttons) onActive(under(event))
    },
    onPointerUp: (event) => {
      if (event.pointerType !== 'mouse') onActive(null)
    },
    onPointerCancel: () => onActive(null),
    onPointerLeave: () => onActive(null),
    onBlur: () => onActive(null),
    onKeyDown: (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (event.key === 'Escape') onActive(null)
      if (!step) return
      event.preventDefault()
      onActive(within(shown + step))
    },
  }
}
