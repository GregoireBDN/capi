import { beforeEach, describe, expect, it } from 'vitest'
import { FieldFlight } from './field-flight'

describe('FieldFlight', () => {
  let shell: HTMLElement
  let header: HTMLElement
  let flight: FieldFlight
  /** The field's top in the window; the folded line ends at 58. */
  let top: number

  const joined = () => shell.getAttribute('data-page-joined')
  const says = (name: string) => shell.style.getPropertyValue(name)

  /** Its page moved: the field at `at`, under a header on its one line. */
  function move(at: number) {
    top = at
    flight.look()
  }

  beforeEach(() => {
    shell = document.createElement('div')
    shell.innerHTML =
      '<header data-folded="done"><div></div></header><button data-head-joins></button>'
    header = shell.querySelector('header')!
    const bar = header.querySelector('div')!
    header.getBoundingClientRect = () => new DOMRect(0, 52, 390, 89)
    bar.getBoundingClientRect = () => new DOMRect(0, 0, 390, 58)
    shell.querySelector('button')!.getBoundingClientRect = () =>
      new DOMRect(22, top, 346, 56)
    flight = new FieldFlight(header, bar, shell)
    flight.phone = true
    move(75)
  })

  it('leaves the field on the page until it comes near the folded line', () => {
    expect(joined()).toBeNull()
    header.dataset.folded = ''
    move(50)
    expect(joined()).toBeNull()
  })

  it('goes with the page, as high as the field is on it', () => {
    move(40)
    expect(joined()).toBe('')
    expect(says('--field-middle')).toBe('16.00px')
    const narrow = Number(says('--field-narrows'))
    move(20)
    expect(says('--field-middle')).toBe('-4.00px')
    expect(Number(says('--field-narrows'))).toBeGreaterThan(narrow)
    // Its middle on the line's: the magnifier.
    move(1)
    expect(joined()).toBe('done')
  })

  it('turns back with the page, and leaves nothing behind', () => {
    move(-200)
    expect(joined()).toBe('done')
    move(40)
    expect(joined()).toBe('')
    move(75)
    expect(joined()).toBeNull()
    expect(says('--field-narrows')).toBe('')
    expect(says('--field-middle')).toBe('')
  })

  it('let go on the way, ends it or goes back', () => {
    move(60)
    expect(flight.rest()).toBe(-14)
    move(15)
    expect(flight.rest()).toBe(14)
    move(-200)
    expect(flight.rest()).toBeNull()
  })

  it('stays on a page too short to bring it to the line', () => {
    top = 40
    flight.look(10)
    expect(joined()).toBeNull()
  })

  it('does nothing on a computer', () => {
    flight.phone = false
    move(20)
    expect(joined()).toBeNull()
  })
})
