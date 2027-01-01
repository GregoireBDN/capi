import { FIELD_EARLY, fieldFlight } from '@capi/shared/field-flight'

/** On the page's own field, which becomes the folded header's magnifier. */
const FIELD = '[data-head-joins]'

/** On the shell: empty on the way, `done` once it is the magnifier. */
const JOINED = 'data-page-joined'

/** How narrow it is, and where its middle is, under the header's top. */
const NARROWS = '--field-narrows'
const MIDDLE = '--field-middle'

/** Where the field is, against the folded line. */
interface Way {
  under: number
  way: number
  middle: number
}

/**
 * The page's own field turns into the magnifier of a phone's folded header
 * as the page moves (the owner, 2026-12-31, #1869: « il faut que ça se
 * transforme en juste une loupe »; 2027-01-01: « Elle suit ton doigt »). A
 * copy of the field in the header (`HeadField`) is drawn on the way
 * (`globals.css`), over the title's line, where the field itself would be.
 */
export class FieldFlight {
  /** The web on a phone. */
  phone = false
  private at = 0
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private readonly header: HTMLElement,
    private readonly bar: HTMLElement,
    private readonly shell: HTMLElement,
  ) {}

  /** The page has moved, and can still move by `left` px. */
  look(left = Infinity) {
    const to = this.way()
    if (!to) return this.stop()
    const { at, narrows } = fieldFlight({ ...to, left })
    // Without motion, the one then the other.
    const next = this.still.matches ? Math.floor(at) : at
    if (next === 0) return this.stop()
    if (next === 1 && this.at === 1) return
    this.at = next
    this.shell.setAttribute(JOINED, next === 1 ? 'done' : '')
    this.shell.style.setProperty(NARROWS, narrows.toFixed(4))
    this.shell.style.setProperty(MIDDLE, `${to.middle.toFixed(2)}px`)
  }

  /** How far a page let go on the way goes on, or back. */
  rest(): number | null {
    const to = this.at > 0 && this.at < 1 ? this.way() : null
    if (!to) return null
    return this.at < 0.5
      ? Math.floor(-FIELD_EARLY - to.under)
      : Math.ceil(to.way - to.under)
  }

  /** The field is on its page: not there yet, or the page leaves. */
  stop() {
    if (this.at === 0) return
    this.at = 0
    this.shell.removeAttribute(JOINED)
    this.shell.style.removeProperty(NARROWS)
    this.shell.style.removeProperty(MIDDLE)
  }

  private way(): Way | null {
    if (!this.phone || this.header.dataset.folded !== 'done') return null
    const field = this.shell.querySelector<HTMLElement>(FIELD)
    if (!field) return null
    const { top, height } = field.getBoundingClientRect()
    const line = this.bar.getBoundingClientRect()
    return {
      under: line.bottom - top,
      way: (height + line.height) / 2,
      middle: top + height / 2 - this.header.getBoundingClientRect().top,
    }
  }
}
