import { describe, expect, it } from 'vitest'
import {
  latestSpan,
  monthSpan,
  type Reading,
  spanCostPerKm,
  undeclaredKm,
  withUndeclaredKm,
} from './odometer'

/** « Compteur » (#965), pure. Synthetic km and amounts. */
const read = (readOn: string, km: number, carId = 'clio'): Reading => ({
  transactionId: `${carId}-${readOn}`,
  carId,
  readOn,
  km,
})
const NOVEMBER = {
  first: '2026-11-01',
  next: '2026-12-01',
  since: '2026-09-01',
}

describe('monthSpan', () => {
  it('runs from the last reading before the month to its last one', () => {
    const span = monthSpan(
      [
        read('2026-10-05', 1_000),
        read('2026-10-22', 1_400),
        read('2026-11-10', 1_700),
        read('2026-11-24', 2_000),
      ],
      NOVEMBER,
    )
    expect(span?.from.readOn).toBe('2026-10-22')
    expect(span?.to.readOn).toBe('2026-11-24')
    expect(span?.km).toBe(600)
  })

  it('is null without two readings: the month keeps its declared km', () => {
    expect(monthSpan([read('2026-11-10', 1_700)], NOVEMBER)).toBeNull()
    expect(monthSpan([read('2026-10-10', 1_700)], NOVEMBER)).toBeNull()
    // A reading older than the window does not count.
    expect(
      monthSpan(
        [read('2026-08-10', 1_000), read('2026-11-10', 1_700)],
        NOVEMBER,
      ),
    ).toBeNull()
  })
})

describe('spanCostPerKm', () => {
  it('takes the fills after the first reading up to the second', () => {
    const span = latestSpan([
      read('2026-10-22', 1_000),
      read('2026-11-24', 1_600),
    ])
    expect(span?.km).toBe(600)
    const fills = [
      // The fill at the first reading filled the tank for the span: out.
      { bookingDate: '2026-10-22', amountCents: 6_000, carId: 'clio' },
      { bookingDate: '2026-11-08', amountCents: 2_000, carId: 'clio' },
      { bookingDate: '2026-11-24', amountCents: 2_500, carId: 'clio' },
      { bookingDate: '2026-11-10', amountCents: 9_900, carId: 'scenic' },
    ]
    // 45 € for 600 km = 7,5 cts/km = 75 tenths of a cent.
    expect(spanCostPerKm(span!, fills)).toBe(75)
  })

  it('is null without km or fills', () => {
    const flat = latestSpan([
      read('2026-10-22', 1_000),
      read('2026-11-24', 1_000),
    ])
    expect(spanCostPerKm(flat!, [])).toBeNull()
    const span = latestSpan([
      read('2026-10-22', 1_000),
      read('2026-11-24', 1_500),
    ])
    expect(spanCostPerKm(span!, [])).toBeNull()
  })
})

describe('undeclared km', () => {
  it('keeps only the km read over the declared ones', () => {
    const spans = new Map([
      ['clio', latestSpan([read('2026-10-22', 0), read('2026-11-24', 700)])!],
      [
        'scenic',
        latestSpan([
          read('2026-10-22', 0, 'scenic'),
          read('2026-11-24', 500, 'scenic'),
        ])!,
      ],
    ])
    const gaps = undeclaredKm(
      spans,
      new Map([
        ['clio', 400],
        // More declared than read: never taken back.
        ['scenic', 900],
      ]),
    )
    expect([...gaps]).toEqual([['clio', 300]])
  })

  it('splits them half and half, an odd km to the car’s driver', () => {
    const km = withUndeclaredKm(
      new Map([['clio', { me: 100, contact: 400 }]]),
      new Map([
        ['clio', 301],
        ['scenic', 40],
      ]),
      new Map([
        ['clio', 'contact'],
        ['scenic', 'me'],
      ]),
    )
    expect(km.get('clio')).toEqual({ me: 250, contact: 551 })
    expect(km.get('scenic')).toEqual({ me: 20, contact: 20 })
  })
})
