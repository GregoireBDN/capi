import { createContext, useContext, useLayoutEffect } from 'react'
import type { ReactNode } from 'react'

/**
 * What stays at the top of a page while it scrolls: its header as drawn at
 * the page's top (`head`), the small line it folds into once the page has
 * moved (`small`), the round keys that go beside « Capi » (`keys`), the
 * month's ‹ › (`under`), the title of the group passing under it, a line
 * of its own in the folded top (`stuck`), and at its bottom the page's main
 * key (`foot`).
 */
export type HeadPart = 'head' | 'small' | 'keys' | 'under' | 'stuck' | 'foot'

/**
 * What a page pinned with `Pinned`, for its header to draw under its title:
 * null without one.
 */
export const HeadUnder = createContext<ReactNode>(null)

/** Given by a `Screen` to what it holds: puts a part at its top. */
export const HeadSlot = createContext<
  ((part: HeadPart, node: ReactNode) => void) | null
>(null)

/**
 * Hands `node` to the page's top, which stays in sight while the page
 * scrolls, and answers whether a page took it: without one, whoever calls
 * draws it in place.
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
 * ‹ › keys, the year's. The header draws it under its title, in place of
 * its line of words (the owner, 2026-12-27: no row of its own).
 */
export function Pinned({ children }: { children: ReactNode }) {
  return usePinned('under', children) ? null : children
}

/**
 * The title of the group whose rows are passing under the page's top
 * (Catégories, the owner's « Le titre reste », 2026-12-30): a line of the
 * folded top's capsule, under the page's name, so the rows pass under one
 * piece of glass and nothing cuts them (his remark on a band of its own).
 */
export function Stuck({ children }: { children: ReactNode }) {
  usePinned('stuck', children)
  return null
}

/**
 * The page's main key, held just above the tab bar while the page scrolls
 * under it (#1649): one key, for a page whose end is far.
 */
export function Docked({ children }: { children: ReactNode }) {
  return usePinned('foot', children) ? null : children
}
