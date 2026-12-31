import { flushSync } from 'react-dom'

/** A place in the window. */
export interface Place {
  x: number
  y: number
}

/** Where the finger last was: the circle opens from there. */
let origin: Place | null = null

/** Kept on every press inside what opens a circle. */
export function irisFrom(event: { clientX: number; clientY: number }) {
  origin = { x: event.clientX, y: event.clientY }
}

/**
 * `welcome`: a step to the next, the screen left behind dims. `theme`: the
 * same screen in its other colours.
 */
type Iris = 'welcome' | 'theme'

/**
 * A change of screen (the owner's « Plein bleu », 2026-12-27): the new one
 * opens as a circle from the key just touched, or from `from`, over the
 * frozen one (`iris` in globals.css), as a view transition, so on the
 * compositor. Without view transitions, or with reduced motion, it just
 * changes.
 */
export function iris(
  change: () => void | Promise<void>,
  kind: Iris = 'welcome',
  from: Place | null = origin,
) {
  if (
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return void change()
  }
  const root = document.documentElement
  root.style.setProperty('--iris-x', from ? `${from.x}px` : '50%')
  root.style.setProperty('--iris-y', from ? `${from.y}px` : '60%')
  root.dataset.iris = kind
  const opening = document.startViewTransition(() => {
    let done: void | Promise<void> = undefined
    flushSync(() => {
      done = change()
    })
    return done
  })
  last = opening
  void opening.finished
    .catch(() => undefined)
    .finally(() => {
      // A circle opened meanwhile keeps its own mark.
      if (last === opening) delete root.dataset.iris
    })
}

let last: ViewTransition | null = null
