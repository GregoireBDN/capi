import { describe, expect, it } from 'vitest'
import {
  costPerKm,
  type Habit,
  monthKm,
  monthTolls,
  perKmContactPart,
  weights,
} from './per-km'
import { contactPart } from './split'

// Synthetic: the owner drives 30 km to work 20 times a month in car A, the
// contact 120 km once a month in car B.
const habits: Habit[] = [
  { id: 'work', driver: 'me', carId: 'A', km: 30, timesPerMonth: 20 },
  { id: 'family', driver: 'contact', carId: 'B', km: 120, timesPerMonth: 1 },
]
const none = { extras: [], away: [] }

describe('monthKm', () => {
  it('adds each one’s habits in their cars', () => {
    expect(monthKm(habits, none)).toEqual(
      new Map([
        ['A', { me: 600, contact: 0 }],
        ['B', { me: 0, contact: 120 }],
      ]),
    )
  })

  it('counts « + trajet » once, in the other car when chosen', () => {
    const km = monthKm(habits, {
      extras: [
        { habitId: 'family', carId: null },
        { habitId: 'family', carId: 'A' },
        { habitId: 'gone', carId: null },
      ],
      away: [],
    })
    expect(km.get('A')).toEqual({ me: 600, contact: 120 })
    expect(km.get('B')).toEqual({ me: 0, contact: 240 })
  })

  it('drops the habits of whoever had no car this month, not their extras', () => {
    const km = monthKm(habits, {
      extras: [{ habitId: 'work', carId: null }],
      away: ['me'],
    })
    expect(km.get('A')).toEqual({ me: 30, contact: 0 })
  })
})

describe('costPerKm', () => {
  it('measures fills ÷ declared km once there are enough fills', () => {
    // 12 345 cts over 1 000 km = 12.345 cts/km → 123 tenths (half to even).
    expect(
      costPerKm({ fillsCents: 12_345, fillCount: 2, km: 1_000, typed: 90 }),
    ).toEqual({ value: 123, measured: true })
  })

  it('keeps the typed value until then, else none', () => {
    expect(
      costPerKm({ fillsCents: 5_000, fillCount: 1, km: 600, typed: 90 }),
    ).toEqual({ value: 90, measured: false })
    expect(
      costPerKm({ fillsCents: 5_000, fillCount: 3, km: 0, typed: null }),
    ).toEqual({ value: null, measured: false })
  })
})

describe('weights and the split', () => {
  const km = monthKm(habits, none)

  it('weighs km × each car’s cost', () => {
    const w = weights(
      km,
      new Map([
        ['A', 60],
        ['B', 140],
      ]),
    )
    expect(w).toEqual({ me: 36_000n, contact: 16_800n })
    // 10 000 × 16 800 / 52 800 = 3 181.8… → 3 182.
    expect(perKmContactPart(10_000, w)).toBe(3_182)
    expect(
      contactPart({ mode: 'per_km', contactBps: null, weight: w }, [
        { id: 'f', amountCents: 10_000, driver: null },
      ]),
    ).toBe(3_182)
  })

  it('rounds half to even', () => {
    // 101 × 1 / 2 = 50.5 → 50; 103 × 1 / 2 = 51.5 → 52.
    expect(perKmContactPart(101, { me: 1n, contact: 1n })).toBe(50)
    expect(perKmContactPart(103, { me: 1n, contact: 1n })).toBe(52)
  })

  it('gives a car without a cost the average of the others', () => {
    const w = weights(
      km,
      new Map<string, number | null>([
        ['A', 60],
        ['B', null],
      ]),
    )
    expect(w).toEqual({ me: 36_000n, contact: 7_200n })
  })

  it('weighs every km the same when no car has a cost', () => {
    const w = weights(
      km,
      new Map<string, number | null>([
        ['A', null],
        ['B', null],
      ]),
    )
    expect(w).toEqual({ me: 600n, contact: 120n })
  })

  it('puts the whole pot on the one who drove when the other was away', () => {
    const awayContact = weights(
      monthKm(habits, { extras: [], away: ['contact'] }),
      new Map([
        ['A', 60],
        ['B', 140],
      ]),
    )
    expect(perKmContactPart(9_999, awayContact)).toBe(0)
    const awayMe = weights(
      monthKm(habits, { extras: [], away: ['me'] }),
      new Map([
        ['A', 60],
        ['B', 140],
      ]),
    )
    expect(perKmContactPart(9_999, awayMe)).toBe(9_999)
  })

  it('halves the pot when nobody drove', () => {
    expect(perKmContactPart(5_001, { me: 0n, contact: 0n })).toBe(2_500)
  })

  it('stays exact on large weights', () => {
    const w = { me: 2_000_000_000_000n, contact: 1_000_000_000_001n }
    expect(perKmContactPart(900_000_00, w)).toBe(30_000_000)
  })
})

describe('tolls and wear (#1125)', () => {
  // The contact's family trip has a 12,30 € toll; car B wears 3 cts/km.
  const tolled: Habit[] = [habits[0], { ...habits[1], tollCents: 1_230 }]
  const costs = new Map([
    ['A', 60],
    ['B', 140],
  ])

  it('adds each one’s tolls: habits × times, extras once, none when away', () => {
    expect(monthTolls(tolled, none)).toEqual({ me: 0, contact: 1_230 })
    expect(
      monthTolls(tolled, {
        extras: [{ habitId: 'family', carId: 'A' }],
        away: [],
      }),
    ).toEqual({ me: 0, contact: 2_460 })
    expect(
      monthTolls(tolled, {
        extras: [{ habitId: 'family', carId: null }],
        away: ['contact'],
      }),
    ).toEqual({ me: 0, contact: 1_230 })
  })

  it('counts wear per km with the car’s cost and tolls in tenths of a cent', () => {
    const km = monthKm(tolled, none)
    const w = weights(km, costs, {
      wear: new Map([['B', 30]]),
      tolls: monthTolls(tolled, none),
    })
    // me: 600 × 60; contact: 120 × (140 + 30) + 1 230 × 10.
    expect(w).toEqual({ me: 36_000n, contact: 32_700n })
    // 10 000 × 32 700 / 68 700 = 4 759.82… → 4 760.
    expect(perKmContactPart(10_000, w)).toBe(4_760)
  })

  it('rounds the split half to even with tolls', () => {
    // Equal weights from a toll alone: 1 001 / 2 = 500.5 → 500.
    const w = weights(new Map(), costs, { tolls: { me: 5, contact: 5 } })
    expect(w).toEqual({ me: 50n, contact: 50n })
    expect(perKmContactPart(1_001, w)).toBe(500)
  })

  it('leaves wear and tolls out when no car has a fuel cost', () => {
    const w = weights(
      monthKm(tolled, none),
      new Map<string, number | null>([
        ['A', null],
        ['B', null],
      ]),
      { wear: new Map([['B', 30]]), tolls: { me: 0, contact: 1_230 } },
    )
    expect(w).toEqual({ me: 600n, contact: 120n })
  })
})
