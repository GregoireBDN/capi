import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { RefObject } from 'react'
import { figureInHead } from '@capi/shared/head-figure'
import type { HeadFigure, PassedFigure } from '@capi/shared/head-figure'
import { APP_SCROLL_ID } from './app-scroll'

/**
 * On what a page's folded header can show: a big figure of its own text, or
 * a day with `data-head-value`. `data-head-name` says what it is,
 * `data-head-leads` puts that name before the page's month.
 */
const FIGURE = '[data-head-figure]'

/** « 1 411 € », the day's name…: what one mark says, now. */
function read(el: HTMLElement): HeadFigure {
  const { headValue, headName, headLeads } = el.dataset
  return {
    value: (headValue ?? el.textContent.trim()) || undefined,
    name: headName || undefined,
    leads: headLeads !== undefined,
  }
}

/** The figure the reader has just passed: gone under `line`, in the window. */
export function passedFigure(
  scroller: HTMLElement,
  line: number,
): HeadFigure | null {
  const passed: PassedFigure[] = []
  for (const el of scroller.querySelectorAll<HTMLElement>(FIGURE)) {
    const { bottom, height } = el.getBoundingClientRect()
    if (height > 0 && bottom < line) passed.push({ at: bottom, ...read(el) })
  }
  const last = figureInHead(passed)
  return last && { value: last.value, name: last.name, leads: last.leads }
}

function same(a: HeadFigure | null, b: HeadFigure | null): boolean {
  if (!a || !b) return a === b
  return a.value === b.value && a.name === b.name && a.leads === b.leads
}

/**
 * What the page's folded header shows on a phone (the owner's « Le chiffre
 * te suit », 2026-12-31, #1838; the rule is `@capi/shared/head-figure`):
 * read as the page moves, and when what it says changes under the reader.
 * Nothing on a computer, nor before the header is one line.
 */
export function useHeadFigure(
  header: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
): HeadFigure | null {
  const [figure, setFigure] = useState<HeadFigure | null>(null)
  useEffect(() => {
    const own = header.current
    const scroller = own?.closest<HTMLElement>(`#${APP_SCROLL_ID}`)
    if (!own || !scroller) return
    const look = () => {
      const line = isLine(own) && bar.current?.getBoundingClientRect().bottom
      const next = line ? passedFigure(scroller, line) : null
      setFigure((shown) => (same(shown, next) ? shown : next))
    }
    let frame = 0
    const later = () => {
      cancelAnimationFrame(frame)
      // Drawn in the same frame: a page put back at its place (« Mode
      // discret ») never shows its line without the figure.
      frame = requestAnimationFrame(() => flushSync(look))
    }
    // `usePinnedHeader` folds the header on the same event, before this.
    scroller.addEventListener('scroll', later, { passive: true })
    const changes = new MutationObserver(later)
    changes.observe(scroller, {
      childList: true,
      characterData: true,
      subtree: true,
    })
    later()
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', later)
      changes.disconnect()
    }
  }, [header, bar])
  return figure
}

/** Folded to the end, on a phone. */
function isLine(header: HTMLElement): boolean {
  return (
    header.dataset.folded === 'done' &&
    !window.matchMedia('(width >= 48rem)').matches
  )
}
