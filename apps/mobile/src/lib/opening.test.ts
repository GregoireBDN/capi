import { describe, expect, it } from 'vitest'
import {
  hidesName,
  leavingBy,
  namePlace,
  SEEN_AGAIN_MS,
  setNamePlace,
  waitBeforeLeaving,
} from './opening'

const place = (x: number) => ({ x, y: 0, width: 100, height: 60 })

describe('leavingBy', () => {
  it('carries the name to a page that draws it', () => {
    expect(leavingBy({ still: false, named: true, failed: false })).toBe(
      'carry',
    )
  })

  it('carries it to the lock over a failure', () => {
    expect(leavingBy({ still: false, named: true, failed: true })).toBe('carry')
  })

  it('melts into a page without the name', () => {
    expect(leavingBy({ still: false, named: false, failed: false })).toBe(
      'dissolve',
    )
  })

  it('does not announce a failure with the name', () => {
    expect(leavingBy({ still: false, named: false, failed: true })).toBe('fade')
  })

  it('only fades when animations are reduced', () => {
    expect(leavingBy({ still: true, named: true, failed: false })).toBe('fade')
  })
})

describe('waitBeforeLeaving', () => {
  it('never holds the first opening back', () => {
    expect(waitBeforeLeaving({ again: false, shownFor: 0 })).toBe(0)
  })

  it('shows the loader long enough when it comes back', () => {
    expect(waitBeforeLeaving({ again: true, shownFor: 100 })).toBe(
      SEEN_AGAIN_MS - 100,
    )
    expect(waitBeforeLeaving({ again: true, shownFor: 5_000 })).toBe(0)
  })
})

describe('the name of the page', () => {
  it('is the lock’s before the page’s, and none once they are gone', async () => {
    const page = Symbol('page')
    const lock = Symbol('lock')
    expect(await namePlace()).toBeNull()
    setNamePlace(lock, () => Promise.resolve(place(1)), true)
    setNamePlace(page, () => Promise.resolve(place(2)))
    expect(await namePlace()).toEqual(place(1))
    setNamePlace(lock, null)
    expect(await namePlace()).toEqual(place(2))
    setNamePlace(page, null)
    expect(await namePlace()).toBeNull()
  })

  it('stays unseen only while the cover carries its own', () => {
    expect(hidesName({ covered: true, again: false, carries: true })).toBe(true)
    expect(hidesName({ covered: true, again: false, carries: false })).toBe(
      false,
    )
    expect(hidesName({ covered: false, again: false, carries: true })).toBe(
      false,
    )
  })
})
