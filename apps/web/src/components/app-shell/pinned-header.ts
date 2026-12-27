import { useEffect, useRef } from 'react'
import { APP_SCROLL_ID } from './app-scroll'

/** How tall the page's header is, for what sticks under it. */
export const PAGE_HEADER_HEIGHT = '--page-header'

/**
 * The page's header stays at the top of the scrolling area (the owner,
 * 2026-12-27): tells that area how tall it is (`--page-header`), so that
 * another sticky element of the page sticks under it, never over it.
 */
export function usePinnedHeader() {
  const header = useRef<HTMLElement>(null)
  useEffect(() => {
    const own = header.current
    const scroller = own?.closest<HTMLElement>(`#${APP_SCROLL_ID}`)
    if (!own || !scroller || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() =>
      scroller.style.setProperty(PAGE_HEADER_HEIGHT, `${own.offsetHeight}px`),
    )
    observer.observe(own)
    return () => {
      observer.disconnect()
      scroller.style.removeProperty(PAGE_HEADER_HEIGHT)
    }
  }, [])
  return header
}
