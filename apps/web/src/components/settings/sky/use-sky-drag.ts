import { skyAtX, skyHeld, skyRun, skyThemeAt } from '@capi/shared/theme-sky'
import type { SkyTheme } from '@capi/shared/theme-sky'
import { useRef } from 'react'
import type { PointerEvent } from 'react'
import type { Spring } from './spring'

/** Less than this is a tap. */
const TAP = 4
/** How far ahead the body's speed carries it once let go, in seconds. */
const THROW = 0.12
const FASTEST = 4

interface Drag {
  pointer: number
  /** Where the finger and the body were. */
  x: number
  at: number
  moved: boolean
  lastX: number
  lastTime: number
}

/** Pushing the sun: the body follows the finger, then goes to a stop. */
export function useSkyDrag(
  body: Spring,
  onChoose: (theme: SkyTheme) => void,
  onLeave: () => void,
) {
  const drag = useRef<Drag | null>(null)

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0 || drag.current) return
    body.stop()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId,
      x: event.clientX,
      at: body.at,
      moved: false,
      lastX: event.clientX,
      lastTime: event.timeStamp,
    }
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const held = drag.current
    if (held?.pointer !== event.pointerId) return
    held.moved ||= Math.abs(event.clientX - held.x) > TAP
    if (!held.moved) return
    const run = skyRun(event.currentTarget.clientWidth)
    const seconds = Math.max(0.008, (event.timeStamp - held.lastTime) / 1000)
    const speed = (event.clientX - held.lastX) / run / seconds
    held.lastX = event.clientX
    held.lastTime = event.timeStamp
    body.hold(
      skyHeld(held.at + (event.clientX - held.x) / run),
      Math.min(FASTEST, Math.max(-FASTEST, speed)),
    )
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const held = drag.current
    if (held?.pointer !== event.pointerId) return
    drag.current = null
    if (held.moved) return onChoose(skyThemeAt(body.at + body.speed * THROW))
    const { left, width } = event.currentTarget.getBoundingClientRect()
    onChoose(skyThemeAt(skyAtX(event.clientX - left, width)))
  }

  /** The page scrolls instead: nothing was chosen. */
  function onPointerCancel(event: PointerEvent<HTMLElement>) {
    if (drag.current?.pointer !== event.pointerId) return
    drag.current = null
    onLeave()
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
}
