/** The page's words are gone by then: 0 the picture in its place, 1 whole. */
const WORDS_GONE = 0.6

export interface LiftedPicture {
  /** The picture's place, from where it grows. */
  box: DOMRect
  /** `pulled`: 0 in its place, 1 the whole window. */
  draw: (pulled: number) => void
  drop: () => void
}

/** A copy that stands over the page, its canvas drawn as well. */
function copyOf(shot: HTMLElement, box: DOMRect): HTMLElement {
  const copy = shot.cloneNode(true) as HTMLElement
  const from = shot.querySelector('canvas')
  const to = copy.querySelector('canvas')
  if (from && to) to.getContext('2d')?.drawImage(from, 0, 0)
  copy.setAttribute('aria-hidden', 'true')
  copy.tabIndex = -1
  Object.assign(copy.style, {
    position: 'fixed',
    zIndex: '1',
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    maxWidth: 'none',
    margin: '0',
    pointerEvents: 'none',
    transformOrigin: '0 0',
    willChange: 'transform',
  })
  return copy
}

/**
 * The picture of « Un retour » taken out of the page, to grow under a finger
 * (`use-leave-pull.ts`) while the rest fades. It becomes the one the screen
 * grows from (`screen-to-picture.ts`). `null` when there is none.
 */
export function liftPicture(page: HTMLElement): LiftedPicture | null {
  const shot = page.querySelector<HTMLElement>('[data-feedback-shot]')
  if (!shot) return null
  const box = shot.getBoundingClientRect()
  const around = [...page.children].filter(
    (node) => node instanceof HTMLElement,
  )
  const copy = copyOf(shot, box)
  const key = copy.querySelector('span')
  const rounded = copy.querySelector('canvas') ?? copy
  const corner = parseFloat(getComputedStyle(shot).borderTopLeftRadius)
  page.append(copy)
  // Hides the page's own, even drawn meanwhile (`globals.css`).
  page.dataset.pictureLifted = ''
  return {
    box,
    draw(pulled) {
      const scale = 1 + (window.innerWidth / box.width - 1) * pulled
      const [x, y] = [-box.left * pulled, -box.top * pulled]
      copy.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
      // As round on the screen however large it is.
      rounded.style.borderRadius = `${corner / scale}px`
      // « Cacher » is a key of the page, not of the screen.
      if (key) key.style.opacity = String(Math.max(0, 1 - pulled * 8))
      const words = String(Math.max(0, 1 - pulled / WORDS_GONE))
      for (const node of around) node.style.opacity = words
    },
    drop() {
      copy.remove()
      delete page.dataset.pictureLifted
      for (const node of around) node.style.opacity = ''
    },
  }
}

/** With reduced motion nothing grows: the page fades under the finger. */
export function fadePage(page: HTMLElement): LiftedPicture | null {
  const shot = page.querySelector<HTMLElement>('[data-feedback-shot]')
  if (!shot) return null
  return {
    box: shot.getBoundingClientRect(),
    draw: (pulled) => (page.style.opacity = String(1 - pulled)),
    drop: () => (page.style.opacity = ''),
  }
}
