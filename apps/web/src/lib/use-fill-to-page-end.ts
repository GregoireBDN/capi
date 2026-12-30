import { useLayoutEffect, useRef } from 'react'

/**
 * A section that reaches the end of the page's room: its height is what
 * is left of the app's scroller under it, less the page's own end.
 */
export function useFillToPageEnd() {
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
      el.style.minHeight = `${scroller.clientHeight - above - end}px`
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(scroller)
    return () => watch.disconnect()
  }, [])
  return section
}
