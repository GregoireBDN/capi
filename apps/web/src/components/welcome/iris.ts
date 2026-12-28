import { flushSync } from 'react-dom'

/** Where the finger last was, in the window: the circle opens from there. */
let origin: { x: number; y: number } | null = null

/** Kept on every press inside the welcome. */
export function irisFrom(event: { clientX: number; clientY: number }) {
  origin = { x: event.clientX, y: event.clientY }
}

/**
 * The welcome's change of screen (the owner's « Plein bleu », 2026-12-27):
 * the next screen opens as a circle from the key just touched, over the
 * frozen one (`welcome-iris` in globals.css), as a view transition, so on
 * the compositor. Without view transitions, or with reduced motion, it
 * just changes.
 */
export function iris(change: () => void | Promise<void>) {
  if (
    !('startViewTransition' in document) ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return void change()
  }
  const root = document.documentElement
  root.style.setProperty('--iris-x', origin ? `${origin.x}px` : '50%')
  root.style.setProperty('--iris-y', origin ? `${origin.y}px` : '60%')
  root.dataset.welcomeIris = ''
  const opening = document.startViewTransition(() => {
    let done: void | Promise<void> = undefined
    flushSync(() => {
      done = change()
    })
    return done
  })
  void opening.finished
    .catch(() => undefined)
    .finally(() => delete root.dataset.welcomeIris)
}
