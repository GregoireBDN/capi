import { headFold } from '@capi/shared/head-figure'

/** On what the page's header moves between its two shapes. */
export const HEAD_PART = 'data-head-part'

/** A part that a computer leaves in its folded place. */
const ON_PHONE = 'phone'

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

/** A part as it is laid out, whole or folded. */
interface Look {
  box: DOMRect
  /** Its text's size and line, in px; nothing for a picture. */
  font: number
  line: number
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
 *
 * On a phone (`phone`, 2026-12-31, #1838) the line is the screen's first one,
 * over « Capi », and the month stays under the title all the way.
 */
export class FoldScrub {
  private shapes: Shapes | null = null
  private at = 0
  /** How far the page moves for the whole change. */
  private room = Infinity
  /** The web on a phone: one line, its month under its title. */
  phone = false
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private readonly header: HTMLElement,
    private readonly bar: HTMLElement,
    private readonly shell: HTMLElement,
  ) {}

  /**
   * Draws the header for a page scrolled by `scrolled` px, of the `farthest`
   * it can: too short to fold it whole on a phone, it leaves it whole.
   */
  to(scrolled: number, farthest = Infinity) {
    if (scrolled <= 0) return this.open()
    // Folded and further down: nothing changes.
    if (this.at === 1 && scrolled >= this.room) return
    const shapes = this.shapes ?? this.measure()
    this.room = shapes.whole - shapes.folded
    const exact = this.phone
      ? headFold({ moved: scrolled, room: this.room, farthest })
      : foldProgress(scrolled, this.room)
    const next = this.still.matches ? Math.floor(exact) : exact
    if (next === 0) return this.open()
    this.header.setAttribute('data-folded', next === 1 ? 'done' : '')
    this.shell.setAttribute('data-page-folded', next === 1 ? 'done' : '')
    this.shell.style.setProperty(FOLD, next.toFixed(4))
    const band = shapes.folded + (1 - next) * this.room
    this.shell.style.setProperty(BAND, `${band.toFixed(2)}px`)
    this.place(shapes.parts, next)
    this.at = next
    // Folded for good: measured again the next time it moves.
    if (next === 1) this.shapes = null
  }

  /** Where a page left half way goes: whole, or one line. */
  rest(): number | null {
    if (this.at === 0 || this.at === 1) return null
    return this.at < 0.5 ? 0 : Math.ceil(this.room)
  }

  /** Each part where it stands at `next`. */
  private place(parts: readonly Part[], next: number) {
    if (this.phone) {
      for (const part of parts)
        if (next === 1) part.el.style.transform = ''
        else draw(part, 1 - next)
      return
    }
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
    if (this.at === 0) {
      // Measured, then not moved after all.
      this.header.removeAttribute('data-folded')
      return
    }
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
    const els = partsOf(this.bar).filter(
      (el) => this.phone || el.getAttribute(HEAD_PART) !== ON_PHONE,
    )
    for (const el of els) el.style.transform = ''
    this.header.removeAttribute('data-folded')
    const whole = this.bar.offsetHeight
    const from = els.map(look)
    this.header.setAttribute('data-folded', '')
    const top = this.header.getBoundingClientRect().top
    const folded = Math.max(0, this.bar.getBoundingClientRect().bottom - top)
    const parts = els.map((el, index): Part => {
      const now = look(el)
      if (this.phone) return { el, hops: false, ...travel(from[index], now) }
      const to = now.box
      const old = from[index].box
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

function look(el: HTMLElement): Look {
  const { fontSize, lineHeight } = getComputedStyle(el)
  const text = el.tagName === 'H1' || el.getAttribute(HEAD_PART) === 'hops'
  return {
    box: el.getBoundingClientRect(),
    font: (text && Number.parseFloat(fontSize)) || 0,
    line: (text && Number.parseFloat(lineHeight)) || 0,
  }
}

/** The middle of a text's first line, or of a picture. */
function middle({ box, line }: Look): number {
  return box.top + (line > 0 && box.height > 1.6 * line ? line : box.height) / 2
}

/**
 * From its folded place back to its whole one: a text by the size of its
 * letters and the middle of its first line, whatever its lines' heights.
 */
function travel(old: Look, to: Look): Omit<Part, 'el' | 'hops'> {
  const heights = to.box.height > 0 ? old.box.height / to.box.height : 1
  const size = (to.font > 0 ? old.font / to.font : heights) || 1
  const half = middle(to) - to.box.top
  return {
    x: old.box.left - to.box.left,
    y: middle(old) - size * half - to.box.top,
    size,
    left: to.box.left,
    top: to.box.top,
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
