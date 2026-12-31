import { useEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import {
  FEEDBACK_TAB,
  pulledTo,
  pullOpens,
  pullSpeed,
} from '@capi/shared/feedback-tab'
import { fingerSpeed } from './finger-speed'
import type { FingerPoint } from './finger-speed'
import type { TabSpring } from './use-tab-spring'

/** Moving less than this is a tap (px). */
const TAP = 5
/** A browser may still say « click » after the finger has left. */
const CLICK_MS = 500

interface Pull {
  /** Where the finger took it, and how open it was. */
  x: number
  from: number
  moved: boolean
  recent: FingerPoint[]
}

/**
 * The finger on the tab: it holds the drop's tip, which goes where it goes,
 * and lets it open or go back. A mouse stretches it by coming over it, and
 * clicks: `isClick` says whether a click is one of its own.
 */
export function useTabPull(
  spring: TabSpring,
  { onTap, onPulled }: { onTap: () => void; onPulled: () => void },
) {
  const key = useRef<HTMLButtonElement>(null)
  const pull = useRef<Pull | null>(null)
  const left = useRef(-CLICK_MS)

  // At the screen's edge, Safari would take the finger to turn the page.
  useEffect(() => {
    const node = key.current
    const keep = (event: TouchEvent) => event.preventDefault()
    node?.addEventListener('touchstart', keep, { passive: false })
    return () => node?.removeEventListener('touchstart', keep)
  }, [])

  function take(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse' || !event.isPrimary) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pull.current = { x: event.clientX, from: 0, moved: false, recent: [] }
    spring.go(FEEDBACK_TAB.held)
  }
  function follow(event: PointerEvent<HTMLElement>) {
    const held = pull.current
    if (!held || !event.isPrimary) return
    if (!held.moved) {
      if (Math.abs(held.x - event.clientX) < TAP) return
      Object.assign(held, { moved: true, x: event.clientX, from: spring.at() })
    }
    held.recent.push({ at: -event.clientX, moment: event.timeStamp })
    spring.hold(pulledTo(held.from, held.x - event.clientX))
  }
  function letGo(event: PointerEvent<HTMLElement>) {
    const held = pull.current
    if (!held || !event.isPrimary) return
    pull.current = null
    left.current = event.timeStamp
    if (event.type === 'pointercancel') return spring.go(0)
    if (!held.moved) return onTap()
    const speed = fingerSpeed(held.recent, event.timeStamp)
    if (pullOpens(spring.at(), speed)) onPulled()
    else spring.go(0, pullSpeed(speed))
  }
  return {
    isClick: (at: number) => at - left.current > CLICK_MS,
    finger: {
      ref: key,
      onPointerDown: take,
      onPointerMove: follow,
      onPointerUp: letGo,
      onPointerCancel: letGo,
    },
  }
}
