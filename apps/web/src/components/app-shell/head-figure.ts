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

/**
 * On the page's own field (the dashboard's « Demander à Capi »), whose small
 * copy `PageHeader` draws in its line (`field`).
 */
const FIELD = '[data-head-joins]'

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

/** The page's field has gone under `line`: its header takes it over. */
export function passedField(scroller: HTMLElement, line: number): boolean {
  const box = scroller.querySelector(FIELD)?.getBoundingClientRect()
  return box !== undefined && box.height > 0 && box.bottom < line
}

/** What the page's folded header takes from the page, on a phone. */
export interface Passed {
  figure: HeadFigure | null
  field: boolean
}

const NOTHING: Passed = { figure: null, field: false }

function sameFigure(a: HeadFigure | null, b: HeadFigure | null): boolean {
  if (!a || !b) return a === b
  return a.value === b.value && a.name === b.name && a.leads === b.leads
}

function same(a: Passed, b: Passed): boolean {
  return a.field === b.field && sameFigure(a.figure, b.figure)
}

/**
 * What the page's folded header shows on a phone (the owner's « Le chiffre
 * te suit », 2026-12-31, #1838; the rule is `@capi/shared/head-figure`):
 * read as the page moves, and when what it says changes under the reader.
 * So is the page's field, once it has gone. Nothing on a computer, nor
 * before the header is one line.
 */
export function useHeadPassed(
  header: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
): Passed {
  const [passed, setPassed] = useState(NOTHING)
  useEffect(() => {
    const own = header.current
    const scroller = own?.closest<HTMLElement>(`#${APP_SCROLL_ID}`)
    if (!own || !scroller) return
    const look = () => {
      const line = isLine(own) && bar.current?.getBoundingClientRect().bottom
      const next = line
        ? {
            figure: passedFigure(scroller, line),
            field: passedField(scroller, line),
          }
        : NOTHING
      setPassed((shown) => (same(shown, next) ? shown : next))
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
  return passed
}

/** Folded to the end, on a phone. */
function isLine(header: HTMLElement): boolean {
  return (
    header.dataset.folded === 'done' &&
    !window.matchMedia('(width >= 48rem)').matches
  )
}
