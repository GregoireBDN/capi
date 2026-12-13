import { describe, expect, it } from 'vitest'
import {
  contactPart,
  guessCar,
  potCents,
  spreadOverFills,
  tripCents,
  type PotFill,
} from './split'

const fill = (
  id: string,
  amountCents: number,
  driver: PotFill['driver'] = null,
): PotFill => ({ id, amountCents, driver })

describe('contactPart', () => {
  const fills = [fill('a', 5_800, 'contact'), fill('b', 10_401, 'me')]

  it('halves the pot, half to even, the remainder on the owner', () => {
    expect(potCents(fills)).toBe(16_201)
    // 8 100.5 → 8 100: the owner keeps 8 101.
    expect(contactPart({ mode: 'half', contactBps: null }, fills)).toBe(8_100)
    expect(
      contactPart({ mode: 'half', contactBps: null }, [fill('c', 303)]),
    ).toBe(152)
  })

  it('takes the contact’s percentage of the pot', () => {
    expect(contactPart({ mode: 'percent', contactBps: 4_000 }, fills)).toBe(
      6_480,
    )
    expect(contactPart({ mode: 'percent', contactBps: 0 }, fills)).toBe(0)
    expect(contactPart({ mode: 'percent', contactBps: 10_000 }, fills)).toBe(
      16_201,
    )
  })

  it('gives each car’s fills to its driver, then moves borrowed trips', () => {
    const own = { mode: 'own_car' as const, contactBps: null }
    expect(contactPart(own, fills)).toBe(5_800)
    // She took his car for 100 km at 14 cts/km: 14 € more for her.
    expect(
      contactPart(own, fills, [
        { km: 100, costPerKm: 140, borrower: 'contact' },
      ]),
    ).toBe(7_200)
    // He took hers for 650 km at 9,5 cts: 61,75 € less, and he owes.
    expect(
      contactPart(
        own,
        [fill('b', 1_000, 'me')],
        [{ km: 650, costPerKm: 95, borrower: 'me' }],
      ),
    ).toBe(-6_175)
  })

  it('never makes the contact owe more than the pot', () => {
    expect(
      contactPart(
        { mode: 'own_car', contactBps: null },
        [fill('a', 1_000)],
        [{ km: 500, costPerKm: 200, borrower: 'contact' }],
      ),
    ).toBe(1_000)
  })

  it('owes nothing on an empty pot', () => {
    expect(contactPart({ mode: 'half', contactBps: null }, [])).toBe(0)
    expect(contactPart({ mode: 'own_car', contactBps: null }, [])).toBe(0)
  })
})

describe('tripCents', () => {
  it('rounds half to even, nothing without a cost', () => {
    expect(tripCents({ km: 5, costPerKm: 9, borrower: 'me' })).toBe(4) // 4.5
    expect(tripCents({ km: 7, costPerKm: 9, borrower: 'me' })).toBe(6) // 6.3
    expect(tripCents({ km: 15, costPerKm: 9, borrower: 'me' })).toBe(14) // 13.5
    expect(tripCents({ km: 10, costPerKm: null, borrower: 'me' })).toBe(0)
  })
})

describe('spreadOverFills', () => {
  it('adds up exactly, in proportion, never past a fill', () => {
    const fills = [fill('a', 3_333), fill('b', 3_333), fill('c', 3_334)]
    const parts = spreadOverFills(5_000, fills)
    expect(parts.reduce((sum, part) => sum + part.cents, 0)).toBe(5_000)
    for (const part of parts) {
      const of = fills.find((f) => f.id === part.id)!
      expect(part.cents).toBeLessThanOrEqual(of.amountCents)
    }
    expect(spreadOverFills(10_000, fills).map((p) => p.cents)).toEqual([
      3_333, 3_333, 3_334,
    ])
  })

  it('leaves out fills that get nothing', () => {
    expect(spreadOverFills(1, [fill('a', 100), fill('b', 300)])).toEqual([
      { id: 'b', cents: 1 },
    ])
    expect(spreadOverFills(0, [fill('a', 100)])).toEqual([])
    expect(spreadOverFills(-5, [fill('a', 100)])).toEqual([])
  })
})

describe('guessCar', () => {
  it('picks the car whose fills are closest in amount', () => {
    const cars = [
      { id: 'clio', driver: 'contact' as const, picked: [5_500, 6_000] },
      { id: 'scenic', driver: 'me' as const, picked: [9_800, 10_400, 11_000] },
    ]
    expect(guessCar(5_800, cars)).toBe('clio')
    expect(guessCar(9_000, cars)).toBe('scenic')
  })

  it('takes a car without history when the amount is far from the known one', () => {
    const cars = [
      { id: 'clio', driver: 'contact' as const, picked: [5_800] },
      { id: 'scenic', driver: 'me' as const, picked: [] },
    ]
    expect(guessCar(6_200, cars)).toBe('clio')
    expect(guessCar(10_400, cars)).toBe('scenic')
  })

  it('takes the owner’s car without history, null without cars', () => {
    expect(
      guessCar(5_000, [
        { id: 'clio', driver: 'contact', picked: [] },
        { id: 'scenic', driver: 'me', picked: [] },
      ]),
    ).toBe('scenic')
    expect(guessCar(5_000, [])).toBeNull()
  })
})
