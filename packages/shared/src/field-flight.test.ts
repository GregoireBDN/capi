import { describe, expect, it } from 'vitest'
import { fieldFlight } from './field-flight'

describe('fieldFlight', () => {
  it('goes from the page’s field to the round key', () => {
    expect(fieldFlight(0)).toEqual({ narrows: 0, climbs: 0 })
    expect(fieldFlight(1)).toEqual({ narrows: 1, climbs: 1 })
  })

  it('is nearly round before it climbs over the title’s line', () => {
    const { narrows, climbs } = fieldFlight(0.4)
    expect(narrows).toBeGreaterThan(0.8)
    expect(climbs).toBeLessThan(0.25)
  })

  it('stays at its ends past them', () => {
    expect(fieldFlight(-1)).toEqual(fieldFlight(0))
    expect(fieldFlight(2)).toEqual(fieldFlight(1))
  })
})
