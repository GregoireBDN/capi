import { useCallback, useEffect, useRef, useState } from 'react'
import {
  LEAVE_CURVE,
  leaveLength,
  leaveMs,
  leavePulled,
  leaves,
  leaveWay,
} from '@capi/shared/feedback-leave'
import type { LeaveWay } from '@capi/shared/feedback-leave'
import { prefersReducedMotion } from '#/lib/reduced-motion'
import { fingerSpeed } from './finger-speed'
import type { FingerPoint } from './finger-speed'
import { fadePage, liftPicture } from './lifted-picture'
import type { LiftedPicture } from './lifted-picture'
import { stopMoving } from './screen-to-picture'
import type { ThrownBy } from './screen-to-picture'
import { useTabSpring } from './use-tab-spring'
import type { TabSpring } from './use-tab-spring'

/** Safari turns the page from there: nothing to touch is that near. */
const SAFARI_EDGE = 20

interface Finger {
  id: number
  /** Where it began, then where it took the picture. */
  x: number
  y: number
  way: LeaveWay | null
  /** How far the picture was pulled when taken, and the whole way. */
  from: number
  length: number
  recent: FingerPoint[]
}

/** What a finger needs of the page, always the last render's. */
interface Leaving {
  off: boolean
  asks: boolean
  onLeave: (by?: ThrownBy) => void
}

/** Something under the finger has been scrolled: down is its way back up. */
function scrolled(from: EventTarget | null, page: HTMLElement): boolean {
  for (
    let node = from instanceof Element ? from : null;
    node && node !== page;
    node = node.parentElement
  )
    if (node.scrollTop > 0) return true
  return false
}

const isTyping = (page: HTMLElement) =>
  document.activeElement instanceof HTMLTextAreaElement &&
  page.contains(document.activeElement)

/** The picture between the finger and its place. */
function pulledPicture(page: HTMLElement, spring: TabSpring) {
  let lifted = null as LiftedPicture | null
  const drop = () => {
    lifted?.drop()
    lifted = null
  }
  return {
    drop,
    lift() {
      if (lifted) return lifted
      stopMoving()
      lifted = prefersReducedMotion() ? fadePage(page) : liftPicture(page)
      return lifted
    },
    draw(pulled: number) {
      lifted?.draw(pulled)
    },
    /** Back in its place: the page's own is shown again. */
    rest() {
      if (spring.at() === 0) drop()
    },
  }
}

type PulledPicture = ReturnType<typeof pulledPicture>

interface Hand {
  page: HTMLElement
  picture: PulledPicture
  spring: TabSpring
  leaving: () => Leaving
}

/** Which way it goes; `false` once it is the page's, not ours. */
function take(
  held: Finger,
  { touch, on }: { touch: Touch; on: EventTarget | null },
  { page, picture, spring }: Hand,
): LeaveWay | false | null {
  const way = leaveWay(touch.clientX - held.x, touch.clientY - held.y)
  if (way === null) return null
  if (way === false || (way === 'down' && scrolled(on, page))) return false
  // Down over the keyboard puts it away, and no more.
  if (way === 'down' && isTyping(page)) {
    ;(document.activeElement as HTMLElement).blur()
    return false
  }
  const lifted = picture.lift()
  if (!lifted) return false
  const screen = { width: window.innerWidth, height: window.innerHeight }
  Object.assign(held, {
    way,
    x: touch.clientX,
    y: touch.clientY,
    from: spring.at(),
    length: leaveLength(way, lifted.box, screen),
  })
  return way
}

/** The touch handlers, on the page. */
function fingerHandlers(hand: Hand) {
  const { page, picture, spring, leaving } = hand
  let finger: Finger | null = null

  function start(event: TouchEvent) {
    const touch = event.touches[0]
    if (event.touches.length > 1 || leaving().off) return
    if (touch.clientX < SAFARI_EDGE && event.cancelable) event.preventDefault()
    finger = {
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
      way: null,
      from: 0,
      length: 1,
      recent: [],
    }
  }
  function move(event: TouchEvent) {
    const held = finger
    const touch = [...event.touches].find(
      ({ identifier }) => identifier === held?.id,
    )
    if (!held || !touch) return
    if (!held.way) {
      const taken = take(held, { touch, on: event.target }, hand)
      if (taken === false) finger = null
      if (!taken) return
    }
    if (event.cancelable) event.preventDefault()
    // Brought all the way back, it had gone to rest.
    picture.lift()
    const right = held.way === 'right'
    const at = right ? touch.clientX : touch.clientY
    held.recent.push({ at, moment: event.timeStamp })
    const travel = at - (right ? held.x : held.y)
    spring.hold(leavePulled(held.from, travel, held.length))
  }
  function end(event: TouchEvent) {
    const held = finger
    const lifted = [...event.changedTouches]
    if (!held || !lifted.some(({ identifier }) => identifier === held.id))
      return
    finger = null
    if (!held.way) return
    const pulled = spring.at()
    const speed = fingerSpeed(held.recent, event.timeStamp)
    const out = event.type === 'touchend' && leaves(pulled, held.length, speed)
    const { asks, onLeave } = leaving()
    if (out && !asks) {
      const ms = leaveMs(pulled, held.length, speed)
      return onLeave({ ms, curve: LEAVE_CURVE })
    }
    spring.go(0, speed / held.length)
    // Closed as by ‹: the page asks first.
    if (out) page.querySelector<HTMLElement>('[data-leaves]')?.click()
  }
  return { start, move, end }
}

/**
 * A finger leaves « Un retour » (the owner, 2026-12-31): pulled to the right
 * or down, the picture grows back into the screen with it, as in the phone
 * app. Let go before a third of the way, it goes back to its place; so it
 * does when `asks`, as something would be lost. A mouse has ‹ and Escape.
 * Answers the page's ref.
 */
export function useLeavePull(leaving: Leaving) {
  const [page, setPage] = useState<HTMLElement | null>(null)
  const picture = useRef<PulledPicture | null>(null)
  const draw = useCallback((pulled: number) => {
    picture.current?.draw(pulled)
    picture.current?.rest()
  }, [])
  const spring = useTabSpring(draw)
  const last = useRef(leaving)
  useEffect(() => {
    last.current = leaving
  })
  useEffect(() => {
    if (!page) return
    const mine = pulledPicture(page, spring)
    picture.current = mine
    const { start, move, end } = fingerHandlers({
      page,
      picture: mine,
      spring,
      leaving: () => last.current,
    })
    const heard = { passive: false }
    page.addEventListener('touchstart', start, heard)
    page.addEventListener('touchmove', move, heard)
    page.addEventListener('touchend', end)
    page.addEventListener('touchcancel', end)
    return () => {
      page.removeEventListener('touchstart', start)
      page.removeEventListener('touchmove', move)
      page.removeEventListener('touchend', end)
      page.removeEventListener('touchcancel', end)
      picture.current = null
    }
  }, [page, spring])
  return setPage
}
