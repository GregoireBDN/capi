import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

/**
 * A section that reaches the end of the page's room: its height is what
 * is left of the app's scroller under it, less the page's own end. With a
 * `dock` (a sticky key at its end), it reaches the line the key is held
 * at, so the key sits there on a page that does not scroll too.
 */
export function useFillToPageEnd(dock?: RefObject<HTMLElement | null>) {
  const section = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = section.current
    const page = el?.closest<HTMLElement>('#main-content')
    const scroller = page?.parentElement
    if (!el || !page || !scroller) return
    const fit = () => {
      const end = parseFloat(getComputedStyle(page).paddingBottom)
      const above =
        el.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      const key = dock?.current && getComputedStyle(dock.current)
      const held =
        key && key.position === 'sticky' ? parseFloat(key.bottom) : end
      // Past the page's end by as much, so the page gets no taller.
      el.style.marginBottom = `${Math.min(0, held - end)}px`
      el.style.minHeight = `${scroller.clientHeight - above - Math.min(held, end)}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(scroller)
    return () => watch.disconnect()
  }, [dock])
  return section
}
