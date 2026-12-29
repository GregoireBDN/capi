import { useEffect, useRef } from 'react'
import { APP_SCROLL_ID } from './app-scroll'
import { FoldScrub } from './fold-scrub'

/** How tall the page's header is, for what sticks under it. */
export const PAGE_HEADER_HEIGHT = '--page-header'

/** On a phone: folds past this, opens again only at the page's very top. */
const FOLD_AT = 14
const OPEN_AT = 2
/** `md` (`--breakpoint-md`): the web on a computer. */
const COMPUTER = '(width >= 48rem)'

/**
 * The page's header stays at the top of the scrolling area (the owner,
 * 2026-12-27): tells that area how tall it is (`--page-header`), so that
 * another sticky element of the page sticks under it, never over it.
 *
 * It folds into one small line once the page has moved (`data-folded` on the
 * header, the styles are `PageHeader`'s): at once on a phone, opening again
 * only at the page's very top; as the page moves on a computer
 * (`FoldScrub`). The header keeps the room it had whole (`bar` alone gets
 * smaller), so folding moves nothing in the page.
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
    const scrub = shell && new FoldScrub(own, inner, shell)
    const onScroll = () => {
      if (scrub && computer.matches) return scrub.to(scroller.scrollTop)
      const fold = scroller.scrollTop > (folded() ? OPEN_AT : FOLD_AT)
      if (fold === folded()) return
      own.toggleAttribute('data-folded', fold)
      // `AppHeader` draws the capsule's top half (`globals.css`).
      shell?.toggleAttribute('data-page-folded', fold)
    }
    const onResize = () => {
      if (computer.matches) scrub?.reset(scroller.scrollTop)
      else scrub?.open()
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(inner)
    // Already down the page: moved before the app was ready, or back to a
    // page at the place it was left.
    measure()
    const first = requestAnimationFrame(onScroll)
    return () => {
      cancelAnimationFrame(first)
      scroller.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      scrub?.open()
      observer?.disconnect()
      scroller.style.removeProperty(PAGE_HEADER_HEIGHT)
      shell?.removeAttribute('data-page-folded')
    }
  }, [])
  return { header, bar }
}
