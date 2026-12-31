import { createContext, useContext, useEffect, useState } from 'react'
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
  field: boolean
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
