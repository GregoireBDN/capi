import { useEffect, useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'
import { APP_SCROLL_ID } from './app-scroll'
import { FieldFlight } from './field-flight'
import { FoldScrub } from './fold-scrub'
import { useHeadFigure } from './head-figure'

/** How tall the page's header is, for what sticks under it. */
export const PAGE_HEADER_HEIGHT = '--page-header'

/** `md` (`--breakpoint-md`): the web on a computer. */
const COMPUTER = '(width >= 48rem)'

/**
 * The page's header stays at the top of the scrolling area (the owner,
 * 2026-12-27): tells that area how tall it is (`--page-header`), so that
 * another sticky element of the page sticks under it, never over it.
 *
 * It folds into one small line as the page moves (`FoldScrub`,
 * `data-folded` on the header, the styles are `PageHeader`'s and, on a
 * phone, `globals.css`'s). The header keeps the room it had whole (`bar`
 * alone gets smaller), so folding moves nothing in the page. On a phone a
 * page let go half way goes on to one end or the other, its field too.
 *
 * `figure`: what a phone's folded header shows of the page
 * (`useHeadFigure`).
 *
 * `group`: the one shown of a page's groups, each at its top.
 */
export function usePinnedHeader(group?: string) {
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
      // What it covers: on a phone the folded line is over « Capi » too.
      const foot = Math.max(0, inner.offsetTop + inner.offsetHeight)
      scroller.style.setProperty(PAGE_HEADER_HEIGHT, `${foot}px`)
    }
    const scrub = shell && new FoldScrub(own, inner, shell)
    const flight = shell && new FieldFlight(own, inner, shell)
    const onWidth = () => {
      if (scrub) scrub.phone = !computer.matches
      if (flight) flight.phone = !computer.matches
    }
    onWidth()
    const onScroll = () => {
      const farthest = scroller.scrollHeight - scroller.clientHeight
      scrub?.to(scroller.scrollTop, farthest)
      flight?.look(farthest - scroller.scrollTop)
    }
    const onScrollEnd = () => {
      if (computer.matches) return
      const on = flight?.rest() ?? null
      const top = on === null ? scrub?.rest() : scroller.scrollTop + on
      if (top !== null && top !== undefined)
        scroller.scrollTo({ top, behavior: 'smooth' })
    }
    const onResize = () => {
      onWidth()
      scrub?.reset(scroller.scrollTop)
      onScroll()
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('scrollend', onScrollEnd)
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
      scroller.removeEventListener('scrollend', onScrollEnd)
      window.removeEventListener('resize', onResize)
      scrub?.open()
      flight?.stop()
      observer?.disconnect()
      scroller.style.removeProperty(PAGE_HEADER_HEIGHT)
    }
  }, [])
  useGroupStart(group, header, bar)
  return { header, bar, figure: useHeadFigure(header, bar) }
}

/**
 * Another group, chosen from the folded header, is read from its first row,
 * right under the header, which stays folded: its tabs do not move from
 * under the finger (`globals.css` keeps a short group tall enough).
 */
function useGroupStart(
  group: string | undefined,
  header: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
) {
  const last = useRef(group)
  useLayoutEffect(() => {
    if (last.current === group) return
    last.current = group
    const own = header.current
    const inner = bar.current
    if (!own || !inner || own.dataset.folded !== 'done') return
    const folded = inner.offsetTop + inner.offsetHeight
    own
      .closest(`#${APP_SCROLL_ID}`)
      ?.scrollTo({ top: Math.ceil(own.offsetHeight - folded) })
  }, [group, header, bar])
}
