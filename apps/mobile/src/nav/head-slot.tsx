import { createContext, useContext, useLayoutEffect } from 'react'
import type { ReactNode } from 'react'
import type { SharedValue } from 'react-native-reanimated'
import type { HeadFigure } from '@capi/shared/head-figure'
import type { Flight } from './FlyingField'

/**
 * What a page hands to its frame, which keeps it in sight while the page
 * scrolls: its header (`head`), the month's key (`under`), its main
 * action (`main`), its groups' tabs
 * (`tabs`), and at its bottom the page's main key (`foot`).
 */
export type HeadPart = 'head' | 'under' | 'main' | 'tabs' | 'foot'

/** What the header knows of the page under it. */
export interface HeadState {
  /** 0, whole, to 1, one line: it follows the page. */
  fold: SharedValue<number>
  /** Past half way: which of the two shapes a finger touches. */
  folded: boolean
  /** The page's figure, once it has slid under the header. */
  figure: HeadFigure | null
  /** The page's own field, which becomes the magnifier, if it has one. */
  flight: Flight | null
  /** What the page pinned with `Pinned`, drawn under the title. */
  under: ReactNode
  /** Its main action (`HeadMain`), at the title's end. */
  main: ReactNode
}
export const HeadStateContext = createContext<HeadState | null>(null)

/** Given by a `Screen` to what it holds: puts a part in its frame. */
export const HeadSlot = createContext<
  ((part: HeadPart, node: ReactNode) => void) | null
>(null)

/**
 * Hands `node` to the page's frame, and answers whether a page took it:
 * without one, whoever calls draws it in place.
 */
export function usePinned(part: HeadPart, node: ReactNode): boolean {
  const put = useContext(HeadSlot)
  // After every draw: the node is made of what the caller knows now.
  useLayoutEffect(() => {
    put?.(part, node)
    return () => put?.(part, null)
  })
  return put !== null
}

/**
 * What goes with the page's header and stays in sight with it: the month's
 * key, the year's. The header draws it under its title, in place of
 * its line of words (the owner, 2026-12-27: no row of its own).
 */
export function Pinned({ children }: { children: ReactNode }) {
  return usePinned('under', children) ? null : children
}

/**
 * The page's main key, held just above the tab bar while the page scrolls
 * under it (#1649): one key, for a page whose end is far.
 */
export function Docked({ children }: { children: ReactNode }) {
  return usePinned('foot', children) ? null : children
}
