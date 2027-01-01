import { describe, expect, it } from 'vitest'
import { FIELD_EARLY, fieldFlight } from './field-flight'

const WAY = 57
const fly = (under: number, left = 1000) =>
  fieldFlight({ under, way: WAY, left })

describe('fieldFlight', () => {
  it('goes from the page’s field to the round key, and stays there', () => {
    expect(fly(-FIELD_EARLY)).toEqual({ at: 0, narrows: 0 })
    expect(fly(-300)).toEqual({ at: 0, narrows: 0 })
    expect(fly(WAY)).toEqual({ at: 1, narrows: 1 })
    expect(fly(900)).toEqual({ at: 1, narrows: 1 })
  })

  it('has left the title before it is beside it', () => {
    expect(fly(20).narrows).toBeGreaterThan(0.75)
  })

  it('stays on a page too short to bring it to the line', () => {
    expect(fly(20, 30).at).toBe(0)
    expect(fly(20, 37).at).toBeGreaterThan(0)
  })
})
