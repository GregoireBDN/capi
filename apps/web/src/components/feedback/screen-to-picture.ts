import { flushSync } from 'react-dom'
import { prefersReducedMotion } from '#/lib/reduced-motion'

/** Which of the two is the screen's picture now (`globals.css`). */
type Holder = 'screen' | 'picture'

/**
 * « Un retour » opens as the screen shrinks into the picture it will send,
 * and closes as that picture grows back into the screen (the owner's « Page
 * entière », 2026-12-31). The browser moves the one into the other by itself
 * (view transitions); without them, or with reduced motion, `change` alone.
 */
export function moveScreen(from: Holder, change: () => void): void {
  const root = document.documentElement
  if (!('startViewTransition' in document) || prefersReducedMotion())
    return change()
  root.dataset.feedbackShot = from
  const moving = document.startViewTransition(() => {
    flushSync(change)
    root.dataset.feedbackShot = from === 'screen' ? 'picture' : 'screen'
  })
  const done = () => {
    delete root.dataset.feedbackShot
  }
  // A window put away meanwhile skips it: the page is there all the same.
  moving.finished.then(done, done)
}
