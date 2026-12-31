import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FieldFlight } from './field-flight'

describe('FieldFlight', () => {
  let shell: HTMLElement
  let header: HTMLElement
  let flight: FieldFlight
  /** The field's top in the window; the folded line ends at 58. */
  let top: number

  const joined = () => shell.getAttribute('data-page-joined')
  const says = (name: string) => shell.style.getPropertyValue(name)
  const wait = (ms: number) => vi.advanceTimersByTime(ms)

  /** Its page moved: the field at `at`, under a header on its one line. */
  function move(at: number) {
    top = at
    flight.look()
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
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
  afterEach(() => {
    flight.stop()
    vi.useRealTimers()
  })

  it('leaves the field on the page until it touches the folded line', () => {
    expect(joined()).toBeNull()
    header.dataset.folded = ''
    move(50)
    expect(joined()).toBeNull()
  })

  it('flies to the magnifier, narrow before it climbs', () => {
    move(56)
    wait(160)
    expect(joined()).toBe('')
    expect(Number(says('--field-narrows'))).toBeGreaterThan(0.6)
    expect(Number(says('--field-climbs'))).toBeLessThan(0.4)
    // From the line's foot, whatever the page moved since.
    expect(says('--field-from')).toBe('6.00px')
    wait(400)
    expect(joined()).toBe('done')
  })

  it('turns back on its way, and leaves nothing behind', () => {
    move(40)
    wait(200)
    move(80)
    wait(60)
    expect(joined()).toBe('')
    expect(says('--field-from')).toBe('28.00px')
    wait(400)
    expect(joined()).toBeNull()
    expect(says('--field-narrows')).toBe('')
  })

  it('is at its place at once on a page opened already moved', () => {
    flight.stop()
    const bar = header.querySelector('div')!
    flight = new FieldFlight(header, bar, shell)
    flight.phone = true
    move(-300)
    expect(joined()).toBe('done')
  })

  it('does nothing on a computer', () => {
    flight.phone = false
    move(20)
    wait(500)
    expect(joined()).toBeNull()
  })
})
