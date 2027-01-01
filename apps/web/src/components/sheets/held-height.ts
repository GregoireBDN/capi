import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

export function panelOf(element: HTMLElement | null) {
  return element?.closest<HTMLElement>('[data-side]') ?? null
}

/**
 * Keeps the panel at least as tall as it was, less while the keyboard takes
 * its room; a taller page makes it grow smoothly.
 */
export function holdHeight(panel: HTMLElement, height: number) {
  // The heights a half panel never passes (`HalfSheetContent`, `Sheet`).
  const most =
    panel.dataset.side === 'bottom'
      ? '90svh - var(--keyboard-inset, 0px)'
      : '100svh - 2rem'
  panel.style.minHeight = `min(${height}px, calc(${most}))`
  glide(panel, height)
}

/** From `height` to the panel's own, smoothly. */
export function glide(panel: HTMLElement, height: number) {
  const own = panel.offsetHeight
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (own === height || still) return
  panel.animate(
    { height: [`${height}px`, `${own}px`] },
    { duration: 250, easing: 'ease-out' },
  )
}

/**
 * The same for a page that takes a form's place (`HalfFormSheet` `page`,
 * #1308): the panel keeps the form's height under the page and back. Only a
 * `tall` page (a list with a search) is left for the form's own height, in
 * one smooth move: four rows would be lost in it. A form with several steps
 * names each one.
 */
export function useHeldHeight(
  frame: RefObject<HTMLElement | null>,
  page: string,
) {
  const last = useRef({ page, height: 0 })
  useLayoutEffect(() => {
    const panel = panelOf(frame.current)
    if (!panel) return
    const { page: before, height } = last.current
    if (before !== page && height > 0) {
      if (before === 'tall') glide(panel, height)
      else holdHeight(panel, height)
    }
    last.current = { page, height: panel.offsetHeight }
    if (typeof ResizeObserver === 'undefined') return
    // Its height as the page changes: what it holds may have grown since.
    const observer = new ResizeObserver(() => {
      last.current.height = panel.offsetHeight
    })
    observer.observe(panel)
    return () => observer.disconnect()
  }, [frame, page])
}
