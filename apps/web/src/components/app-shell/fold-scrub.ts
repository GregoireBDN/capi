/** On what the page's header moves between its two shapes. */
export const HEAD_PART = 'data-head-part'

/** How far the header is folded, 0 whole to 1 folded, and how tall. */
const FOLD = '--fold'
const BAND = '--fold-band'

/** Where on the way the month leaves the title for the line's end. */
const HOP_AT = 0.35

interface Part {
  el: HTMLElement
  /** From its folded place back to its whole one. */
  x: number
  y: number
  size: number
  /** Its folded place. */
  left: number
  top: number
  /** It changes place (under the title, then at the line's end). */
  hops: boolean
}

interface Shapes {
  whole: number
  folded: number
  parts: Part[]
}

export function foldProgress(scrolled: number, room: number): number {
  if (room <= 0) return 0
  return Math.min(1, Math.max(0, scrolled / room))
}

/**
 * The page's header on a computer folds as the page moves (the owner,
 * 2026-12-29: « faut que tu travailles la transition »): it loses exactly
 * the height the page has scrolled, so the rows stay at the same distance
 * under it and nothing jumps. It is laid out folded as soon as it moves,
 * and its parts are drawn between their two places by `transform` alone.
 * What changes place, the month, fades from one to the other half way.
 */
export class FoldScrub {
  private shapes: Shapes | null = null
  private at = 0
  /** How far the page moves for the whole change. */
  private room = Infinity
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private readonly header: HTMLElement,
    private readonly bar: HTMLElement,
    private readonly shell: HTMLElement,
  ) {}

  /** Draws the header for a page scrolled by `scrolled` px. */
  to(scrolled: number) {
    if (scrolled <= 0) return this.open()
    // Folded and further down: nothing changes.
    if (this.at === 1 && scrolled >= this.room) return
    const shapes = this.shapes ?? this.measure()
    this.room = shapes.whole - shapes.folded
    const exact = foldProgress(scrolled, this.room)
    const next = this.still.matches ? Math.floor(exact) : exact
    if (next === 0) return this.open()
    this.header.toggleAttribute('data-folded', true)
    this.shell.toggleAttribute('data-page-folded', true)
    this.shell.style.setProperty(FOLD, next.toFixed(4))
    const band = shapes.folded + (1 - next) * this.room
    this.shell.style.setProperty(BAND, `${band.toFixed(2)}px`)
    this.place(shapes.parts, next)
    this.at = next
    // Folded for good: measured again the next time it moves.
    if (next === 1) this.shapes = null
  }

  /** Each part where it stands at `next`. */
  private place(parts: readonly Part[], next: number) {
    const title = parts.find(({ el }) => el.tagName === 'H1')
    const hopped = this.at < HOP_AT !== next < HOP_AT
    for (const part of parts) {
      if (hopped) blink(part)
      const arrived = next === 1 || (part.hops && next >= HOP_AT)
      if (arrived) part.el.style.transform = ''
      else if (part.hops && title) under(part, title, 1 - next)
      else draw(part, 1 - next)
    }
  }

  /** The window changed: both shapes are other ones. */
  reset(scrolled: number) {
    this.shapes = null
    this.room = Infinity
    if (this.at > 0) this.to(scrolled)
  }

  /** Whole, as laid out. */
  open() {
    if (this.at === 0) return
    if (this.at >= HOP_AT)
      for (const part of this.shapes?.parts ?? []) blink(part)
    this.at = 0
    this.header.removeAttribute('data-folded')
    this.shell.removeAttribute('data-page-folded')
    this.shell.style.removeProperty(FOLD)
    this.shell.style.removeProperty(BAND)
    for (const el of partsOf(this.bar)) el.style.transform = ''
    this.shapes = null
  }

  /** Both shapes, laid out one after the other within the same frame. */
  private measure(): Shapes {
    const els = partsOf(this.bar)
    for (const el of els) el.style.transform = ''
    this.header.removeAttribute('data-folded')
    const whole = this.bar.offsetHeight
    const from = els.map((el) => el.getBoundingClientRect())
    this.header.toggleAttribute('data-folded', true)
    const top = this.header.getBoundingClientRect().top
    const folded = Math.max(0, this.bar.getBoundingClientRect().bottom - top)
    const parts = els.map((el, index): Part => {
      const to = el.getBoundingClientRect()
      const old = from[index] ?? to
      return {
        el,
        x: old.left - to.left,
        y: old.top - to.top,
        size: to.height > 0 && old.height > 0 ? old.height / to.height : 1,
        left: to.left,
        top: to.top,
        hops: el.getAttribute(HEAD_PART) === 'hops',
      }
    })
    this.shapes = { whole, folded, parts }
    return this.shapes
  }
}

function partsOf(bar: HTMLElement): HTMLElement[] {
  return Array.from(bar.querySelectorAll<HTMLElement>(`[${HEAD_PART}]`))
}

/** `back`: 1 at its whole place, 0 at its folded one. */
function draw({ el, x, y, size }: Part, back: number) {
  move(el, { x: x * back, y: y * back, size: 1 + (size - 1) * back })
}

/** The month, right under the title wherever the title is. */
function under(part: Part, title: Part, back: number) {
  const gap = part.top + part.y - (title.top + title.y)
  const shrunk = (1 + (title.size - 1) * back) / title.size
  move(part.el, {
    x: title.left + title.x * back - part.left,
    y: title.top + title.y * back + gap * shrunk - part.top,
    size: 1,
  })
}

function move(
  el: HTMLElement,
  { x, y, size }: { x: number; y: number; size: number },
) {
  el.style.transformOrigin = '0 0'
  el.style.transform = `translate(${x}px, ${y}px) scale(${size})`
}

/** What changed place shows softly at the new one. */
function blink({ el, hops }: Part) {
  if (!hops || typeof el.animate !== 'function') return
  el.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 180,
    easing: 'ease-out',
  })
}
