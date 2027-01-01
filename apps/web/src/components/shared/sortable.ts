import { useEffect, useRef, useState } from 'react'
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'

/** The list with the item at `from` taken out and put back at `to`. */
export function reorder<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  if (from === to || from < 0 || from >= list.length) return next
  const [item] = next.splice(from, 1)
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item)
  return next
}

/**
 * Where a dragged row lands: a row below moves up once the dragged row's
 * bottom edge passes its middle, a row above moves down once its top edge
 * does. `rows` are the rows' top and height when the drag began, in order.
 */
export function dropIndex(
  rows: readonly { top: number; height: number }[],
  from: number,
  offset: number,
): number {
  const top = rows[from].top + offset
  const bottom = top + rows[from].height
  let index = 0
  rows.forEach((row, i) => {
    const middle = row.top + row.height / 2
    if (i < from ? middle < top : i > from && middle < bottom) index += 1
  })
  return index
}

type Drag = {
  from: number
  to: number
  offset: number
  /** The rows' top and height when the drag began. */
  rows: { top: number; height: number }[]
  /** Set while the row glides to its place, before the order changes. */
  dropping: boolean
}

const EDGE = 56
const DROP_MS = 180

function buzz(ms: number) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(ms)
  } catch {
    // Not every browser lets a page vibrate.
  }
}

function scrollParent(node: HTMLElement | null): HTMLElement | null {
  for (let el = node?.parentElement; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el)
    if (overflowY === 'auto' || overflowY === 'scroll') return el
  }
  return null
}

/** How fast the list scrolls (px a frame) with the finger at `y`, near an edge. */
function edgeSpeed(box: { top: number; bottom: number }, y: number): number {
  if (y < box.top + EDGE) return -Math.ceil((box.top + EDGE - y) / 6)
  if (y > box.bottom - EDGE) return Math.ceil((y - (box.bottom - EDGE)) / 6)
  return 0
}

/**
 * Follows the pointer until it is let go, the scroll area following it near
 * its edges: how far it went, then its end. Returns what stops it.
 */
function trackPointer({
  startY,
  scroller,
  onOffset,
  onEnd,
}: {
  startY: number
  scroller: HTMLElement | null
  onOffset: (offset: number) => void
  onEnd: () => void
}): () => void {
  const startScroll = scroller?.scrollTop ?? 0
  let pointerY = startY
  const report = () =>
    onOffset(pointerY - startY + ((scroller?.scrollTop ?? 0) - startScroll))
  const follow = () => {
    const speed = scroller
      ? edgeSpeed(scroller.getBoundingClientRect(), pointerY)
      : 0
    if (scroller && speed) {
      scroller.scrollTop += speed
      report()
    }
    frame = requestAnimationFrame(follow)
  }
  const move = (event: PointerEvent) => {
    pointerY = event.clientY
    report()
  }
  const end = (event: PointerEvent) => {
    // A cancelled pointer (the system took it) has no position to trust.
    if (event.type === 'pointerup') move(event)
    stop()
    onEnd()
  }
  const stop = () => {
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
  let frame = requestAnimationFrame(follow)
  return stop
}

/** The row being dragged, from the handle's press to its landing. */
function useRowDrag(count: number, onMove: (from: number, to: number) => void) {
  const items = useRef<(HTMLElement | null)[]>([])
  const [drag, setDragState] = useState<Drag | null>(null)
  // Read by the window listeners, which run between renders.
  const dragRef = useRef<Drag | null>(null)
  const setDrag = (next: Drag | null) => {
    dragRef.current = next
    setDragState(next)
  }
  const cleanup = useRef<(() => void) | null>(null)
  useEffect(() => () => cleanup.current?.(), [])

  function follow(offset: number) {
    const current = dragRef.current
    if (!current || current.dropping) return
    const to = dropIndex(current.rows, current.from, offset)
    if (to !== current.to) buzz(6)
    setDrag({ ...current, offset, to })
  }

  function land() {
    cleanup.current = null
    const current = dragRef.current
    if (!current) return
    const { from, to, rows } = current
    const glide = slotTop(rows, from, to) - rows[from].top
    setDrag({ ...current, offset: glide, dropping: true })
    buzz(12)
    const timer = window.setTimeout(() => {
      setDrag(null)
      if (from !== to) onMove(from, to)
    }, DROP_MS)
    cleanup.current = () => window.clearTimeout(timer)
  }

  function start(index: number, event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || dragRef.current) return
    event.preventDefault()
    try {
      // Keeps the moves coming when the finger leaves the handle.
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // A pointer the browser no longer knows: the window listeners do.
    }
    const rows = items.current.slice(0, count).map((el) => {
      const rect = el?.getBoundingClientRect()
      return { top: rect?.top ?? 0, height: rect?.height ?? 0 }
    })
    buzz(10)
    setDrag({ from: index, to: index, offset: 0, rows, dropping: false })
    cleanup.current = trackPointer({
      startY: event.clientY,
      scroller: scrollParent(items.current[index] ?? null),
      onOffset: follow,
      onEnd: land,
    })
  }

  return { items, drag, start }
}

/** Where a row stands while one is dragged: lifted, or out of its way. */
function rowStyle(drag: Drag, index: number): CSSProperties {
  const { from, to, offset, rows, dropping } = drag
  if (index === from) {
    return {
      // Lifted by its shadow, never wider: it stays inside the list.
      transform: `translateY(${offset}px)`,
      transition: dropping
        ? `transform ${DROP_MS}ms cubic-bezier(.2,.9,.3,1.2)`
        : 'transform 80ms ease-out',
      position: 'relative',
      zIndex: 10,
    }
  }
  // The dragged row's height and the space between two rows.
  const gap = rows.length > 1 ? rows[1].top - rows[0].top - rows[0].height : 0
  const step = rows[from].height + gap
  const shift =
    from < to && index > from && index <= to
      ? -step
      : from > to && index >= to && index < from
        ? step
        : 0
  return {
    transform: shift ? `translateY(${shift}px)` : undefined,
    transition: 'transform 200ms cubic-bezier(.2,.8,.2,1)',
  }
}

/**
 * Reordering a vertical list by dragging a handle (#495): the row lifts,
 * the others slide out of its way, it glides into its place when let go.
 * Pointer (touch and mouse) on the handle only, so a tap on the row and
 * scrolling the list keep working; the scroll area follows the finger near
 * its edges. From the keyboard, ↑ ↓ on the focused handle move the row.
 */
export function useSortable({
  count,
  onMove,
}: {
  count: number
  onMove: (from: number, to: number) => void
}) {
  const onMoveRef = useRef(onMove)
  onMoveRef.current = onMove
  const { items, drag, start } = useRowDrag(count, (from, to) =>
    onMoveRef.current(from, to),
  )

  function keyDown(index: number, event: ReactKeyboardEvent<HTMLElement>) {
    const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (!by) return
    event.preventDefault()
    const to = index + by
    if (to < 0 || to >= count) return
    onMoveRef.current(index, to)
  }

  return {
    /** What a row needs: its ref and its style while something is dragged. */
    item: (index: number) => ({
      ref: (el: HTMLElement | null) => {
        items.current[index] = el
      },
      style: drag ? rowStyle(drag, index) : undefined,
      dragging: drag?.from === index,
    }),
    dragging: drag !== null,
    handle: (index: number) => ({
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) =>
        start(index, event),
      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) =>
        keyDown(index, event),
    }),
  }
}

/** The top the row at `from` takes once moved to `to`. */
function slotTop(
  rows: readonly { top: number; height: number }[],
  from: number,
  to: number,
): number {
  if (to === from) return rows[from].top
  return to > from
    ? rows[to].top + rows[to].height - rows[from].height
    : rows[to].top
}

const HOLD_MS = 450
const HOLD_SLACK = 8

/**
 * A pointer held still on something (a finger or the mouse): `onHold` once,
 * with a short buzz. Spread `handlers` on it, and ask `held()` in its click:
 * true for the click that ends the hold, which must do nothing.
 */
export function useHold(onHold: () => void) {
  const onHoldRef = useRef(onHold)
  onHoldRef.current = onHold
  const timer = useRef<number | null>(null)
  const from = useRef({ x: 0, y: 0 })
  const fired = useRef(false)
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => stop, [])
  return {
    handlers: {
      onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
        if (event.button !== 0) return
        stop()
        fired.current = false
        from.current = { x: event.clientX, y: event.clientY }
        timer.current = window.setTimeout(() => {
          timer.current = null
          fired.current = true
          buzz(10)
          onHoldRef.current()
        }, HOLD_MS)
      },
      onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
        const far =
          Math.abs(event.clientX - from.current.x) > HOLD_SLACK ||
          Math.abs(event.clientY - from.current.y) > HOLD_SLACK
        if (far) stop()
      },
      onPointerUp: stop,
      onPointerCancel: stop,
      onPointerLeave: stop,
    },
    held: () => {
      const was = fired.current
      fired.current = false
      return was
    },
  }
}
