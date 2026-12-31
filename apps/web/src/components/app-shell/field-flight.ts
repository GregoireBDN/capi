import { FIELD_FLIGHT, fieldFlight } from '@capi/shared/field-flight'

/** On the page's own field, which becomes the folded header's magnifier. */
const FIELD = '[data-head-joins]'

/** On the shell: empty on the way, `done` once it is the magnifier. */
const JOINED = 'data-page-joined'

/** How narrow it is, how high it has climbed, and where it left the page. */
const NARROWS = '--field-narrows'
const CLIMBS = '--field-climbs'
const FROM = '--field-from'

/**
 * The page's own field flies to the magnifier's place in a phone's folded
 * header once it touches it, and back when it is in sight again (the owner,
 * 2026-12-31, #1869: « il faut que ça se transforme en juste une loupe »).
 * A copy of the field in the header (`HeadField`) is drawn on the way
 * (`globals.css`): the page keeps moving under it. It can turn back on its
 * way, and is at its place at once when the page opens already moved.
 */
export class FieldFlight {
  /** The web on a phone. */
  phone = false
  private at = 0
  private goal = 0
  private frame = 0
  private last = 0
  private opened = false
  /** The folded line's foot, under the header's top. */
  private foot = 0
  private readonly still = window.matchMedia('(prefers-reduced-motion: reduce)')

  constructor(
    private readonly header: HTMLElement,
    private readonly bar: HTMLElement,
    private readonly shell: HTMLElement,
  ) {}

  /** The page has moved: the field is where it was, or in the header. */
  look() {
    this.goal = this.touches() ? 1 : 0
    const atOnce = !this.opened || this.still.matches
    this.opened = true
    if (this.goal === this.at || this.frame) return
    if (atOnce) {
      this.at = this.goal
      return this.draw()
    }
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.step)
  }

  /** The page leaves, or is on a computer now. */
  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.at = 0
    this.goal = 0
    this.draw()
  }

  private field() {
    return this.shell.querySelector<HTMLElement>(FIELD)
  }

  private touches(): boolean {
    if (!this.phone || this.header.dataset.folded !== 'done') return false
    const field = this.field()
    if (!field) return false
    const foot = this.bar.getBoundingClientRect().bottom
    this.foot = foot - this.header.getBoundingClientRect().top
    return field.getBoundingClientRect().top <= foot
  }

  private readonly step = (now: number) => {
    const passed = Math.max(0, now - this.last)
    this.last = now
    this.at =
      this.goal === 1
        ? Math.min(1, this.at + passed / FIELD_FLIGHT.up)
        : Math.max(0, this.at - passed / FIELD_FLIGHT.back)
    this.draw()
    this.frame = this.at === this.goal ? 0 : requestAnimationFrame(this.step)
  }

  private draw() {
    const { style } = this.shell
    if (this.at === 0) {
      this.shell.removeAttribute(JOINED)
      for (const name of [NARROWS, CLIMBS, FROM]) style.removeProperty(name)
      return
    }
    const { narrows, climbs } = fieldFlight(this.at)
    this.shell.setAttribute(JOINED, this.at === 1 ? 'done' : '')
    style.setProperty(NARROWS, narrows.toFixed(4))
    style.setProperty(CLIMBS, climbs.toFixed(4))
    style.setProperty(FROM, `${this.from().toFixed(2)}px`)
  }

  /** The field's top on the page, never under the folded line. */
  private from(): number {
    const field = this.field()
    if (!field) return this.foot
    const top = this.header.getBoundingClientRect().top
    return Math.max(this.foot, field.getBoundingClientRect().top - top)
  }
}
