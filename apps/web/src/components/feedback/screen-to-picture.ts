import { flushSync } from 'react-dom'
import { prefersReducedMotion } from '#/lib/reduced-motion'

/** Which of the two is the screen's picture now (`globals.css`). */
type Holder = 'screen' | 'picture'

const nothing = (): void => undefined

let moving: ViewTransition | null = null

const playing = (part: 'group' | 'old' | 'new') =>
  document.getAnimations().filter(({ effect }) => {
    const drawn = effect instanceof KeyframeEffect && effect.pseudoElement
    return drawn === `::view-transition-${part}(feedback-shot)`
  })

/** How long it takes and its curve, when a finger has begun it. */
export interface ThrownBy {
  ms: number
  curve: readonly number[]
}

/** The page answers a finger while the screen is still on its way. */
export function stopMoving(): void {
  moving?.skipTransition()
}

/** The last bit of the way at the finger's speed (`globals.css`). */
function timeIt(root: HTMLElement, by: ThrownBy | undefined): void {
  if (!by) return
  root.style.setProperty('--feedback-shot-ms', `${by.ms}ms`)
  root.style.setProperty(
    '--feedback-shot-curve',
    `cubic-bezier(${by.curve.join(', ')})`,
  )
}

/**
 * « Un retour » opens as the screen shrinks into the picture it will send,
 * and closes as that picture grows back into the screen (the owner's « Page
 * entière », 2026-12-31). The browser moves the one into the other by itself
 * (view transitions); without them, or with reduced motion, `change` alone.
 *
 * Over once it has reached its place, where the screen stays as it was until
 * the answer is called: its amounts are then seen turning into the covered
 * ones, never an empty frame.
 */
export async function moveScreen(
  from: Holder,
  change: () => void,
  by?: ThrownBy,
): Promise<() => void> {
  const root = document.documentElement
  if (!('startViewTransition' in document) || prefersReducedMotion()) {
    change()
    return nothing
  }
  root.dataset.feedbackShot = from
  timeIt(root, by)
  const mine = document.startViewTransition(() => {
    flushSync(change)
    root.dataset.feedbackShot = from === 'screen' ? 'picture' : 'screen'
  })
  moving = mine
  const done = () => {
    // Another one may have cut it short.
    if (moving !== mine) return
    moving = null
    delete root.dataset.feedbackShot
    root.style.removeProperty('--feedback-shot-ms')
    root.style.removeProperty('--feedback-shot-curve')
  }
  mine.finished.then(done, done)
  let reveal = nothing
  try {
    await mine.ready
    if (from === 'screen') {
      const fading = [...playing('old'), ...playing('new')]
      for (const fade of fading) fade.pause()
      reveal = () => fading.forEach((fade) => fade.play())
    }
    await Promise.all(playing('group').map(({ finished }) => finished))
  } catch {
    // A window put away meanwhile skips it: the page is there all the same.
  }
  return reveal
}
