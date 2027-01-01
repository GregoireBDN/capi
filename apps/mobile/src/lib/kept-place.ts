import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { RefObject } from 'react'
import { subscribeDiscreet } from '@capi/shared/discreet'
import type { HeadFigure } from '@capi/shared/head-figure'

/** Where a page stood when « Mode discret » drew it anew. */
export interface Place {
  /** How far it had moved, of how far it could. */
  moved: number
  farthest: number
  /** The rows of its list a finger had reached. */
  rows: number
  /** What its header showed. */
  figure: HeadFigure | null
}

/** Given by `Redraw`, which stays while the page under it is drawn anew. */
export const PlaceContext = createContext<RefObject<Place | null> | null>(null)

/** Where this page has to start: null at its top, as any page opened. */
export function useLeftPlace(): Place | null {
  const kept = useContext(PlaceContext)
  const [left] = useState(() => kept?.current ?? null)
  useEffect(() => {
    if (kept) kept.current = null
  }, [kept])
  return left
}

/** By then a page drawn anew is as tall as it was. */
const GIVEN_IN = 500

/**
 * Puts a page drawn anew back where it stood. Its first draw is shorter than
 * the page was (the header has not taken its room yet), so the place is given
 * again each time its height changes, until a finger takes the page.
 * `go` must be stable.
 */
export function useGiveBack(left: Place | null, go: (moved: number) => void) {
  const due = useRef(left)
  const give = useCallback(() => {
    if (due.current) go(due.current.moved)
  }, [go])
  const drop = useCallback(() => {
    due.current = null
  }, [])
  useLayoutEffect(() => {
    give()
    const over = setTimeout(drop, GIVEN_IN)
    return () => clearTimeout(over)
  }, [give, drop])
  return { onContentSizeChange: give, onTouchStart: drop }
}

/** Keeps where the page stands as the mode changes, before it is redrawn. */
export function useKeepPlace(stands: () => Place) {
  const kept = useContext(PlaceContext)
  useEffect(
    () =>
      subscribeDiscreet(() => {
        if (kept) kept.current = stands()
      }),
    [kept, stands],
  )
}
