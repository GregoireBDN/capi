import * as React from 'react'

/**
 * Keeps an element's box on whole CSS pixels (#563), by moving its margins
 * by less than a pixel (a transform would not do: the text's
 * baseline is rounded before transforms). Works in a flex row and on an
 * absolutely placed element alike; its classes' own margins are kept.
 *
 * Browsers draw an HTML text's baseline on a whole pixel: digits in an 18px
 * disc that lands at y.5 on the page sit up to half a pixel high or low,
 * which the owner sees on a disc that small. On a whole pixel, the disc's
 * own layout (`cap-trim`) centres them exactly. Re-done when the page's
 * layout or the window changes size, and once the fonts are in.
 */
export function useWholePixel<
  T extends HTMLElement,
>(): React.RefObject<T | null> {
  const ref = React.useRef<T>(null)
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    let frame = 0
    const snap = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const own = element.style
        own.marginTop = own.marginBottom = own.marginLeft = own.marginRight = ''
        const { left, top } = element.getBoundingClientRect()
        const dx = Math.round(left) - left
        const dy = Math.round(top) - top
        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return
        const style = getComputedStyle(element)
        // Both sides of each axis, opposite ways: the box moves by the
        // whole amount whether it is placed from its top or its bottom, or
        // centred in a flex row.
        own.marginLeft = `${parseFloat(style.marginLeft) + dx}px`
        own.marginRight = `${parseFloat(style.marginRight) - dx}px`
        own.marginTop = `${parseFloat(style.marginTop) + dy}px`
        own.marginBottom = `${parseFloat(style.marginBottom) - dy}px`
      })
    }
    snap()
    // Not in every environment (jsdom in tests).
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(snap)
    observer?.observe(document.body)
    window.addEventListener('resize', snap)
    void document.fonts?.ready.then(snap)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', snap)
    }
  }, [])
  return ref
}
