import { createContext, useContext, useLayoutEffect } from 'react'
import type { ReactNode } from 'react'

/** What stays at the top of a page while it scrolls. */
export type HeadPart = 'head' | 'under'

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
 * ‹ › keys, the year's.
 */
export function Pinned({ children }: { children: ReactNode }) {
  return usePinned('under', children) ? null : children
}
