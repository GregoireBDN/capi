import { useEffect, useRef } from 'react'
import { APP_SCROLL_ID } from './app-scroll'

/** How tall the page's header is, for what sticks under it. */
export const PAGE_HEADER_HEIGHT = '--page-header'

/** On a phone: folds past this, opens again only at the page's very top. */
const FOLD_AT = 14
const OPEN_AT = 2
/** `md` (`--breakpoint-md`): the web on a computer. */
const COMPUTER = '(width >= 48rem)'
/** On a computer, how far back up before it opens again. */
const OPEN_BACK = 16

/**
 * Whether the header is folded `scrolled` px down the page. On a computer
 * it folds once the rows have come up by the half it loses, so no empty
 * band shows between the small line and the page.
 */
export function isFolded({
  scrolled,
  now,
  computer,
  whole,
}: {
  scrolled: number
  /** Whether it is folded already. */
  now: boolean
  computer: boolean
  /** The header's height when it is not folded, in px. */
  whole: number
}): boolean {
  if (!computer) return scrolled > (now ? OPEN_AT : FOLD_AT)
  return scrolled > whole / 2 - (now ? OPEN_BACK : 0)
}

/**
 * The page's header stays at the top of the scrolling area (the owner,
 * 2026-12-27): tells that area how tall it is (`--page-header`), so that
 * another sticky element of the page sticks under it, never over it.
 *
 * It folds into one small line once the page has moved (`data-folded` on the
 * header, the styles are `PageHeader`'s) and opens again back at the top
 * (`isFolded`). The header keeps the room it had
 * whole (`bar` alone gets smaller), so folding moves nothing in the page.
 */
export function usePinnedHeader() {
  const header = useRef<HTMLElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const own = header.current
    const inner = bar.current
    const scroller = own?.closest<HTMLElement>(`#${APP_SCROLL_ID}`)
    if (!own || !inner || !scroller) return
    const shell = own.closest<HTMLElement>('[data-app-shell]')
    const computer = window.matchMedia(COMPUTER)
    const folded = () => own.hasAttribute('data-folded')
    const measure = () => {
      if (!folded()) own.style.minHeight = `${inner.offsetHeight}px`
      scroller.style.setProperty(PAGE_HEADER_HEIGHT, `${inner.offsetHeight}px`)
    }
    const onScroll = () => {
      const fold = isFolded({
        scrolled: scroller.scrollTop,
        now: folded(),
        computer: computer.matches,
        whole: own.offsetHeight,
      })
      if (fold === folded()) return
      own.toggleAttribute('data-folded', fold)
      // `AppHeader` draws the capsule's top half (`globals.css`).
      shell?.toggleAttribute('data-page-folded', fold)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(inner)
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      observer?.disconnect()
      scroller.style.removeProperty(PAGE_HEADER_HEIGHT)
      shell?.removeAttribute('data-page-folded')
    }
  }, [])
  return { header, bar }
}
