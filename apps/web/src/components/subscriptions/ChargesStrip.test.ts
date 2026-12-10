import { describe, expect, it } from 'vitest'
import { planCharges } from './ChargesStrip'

describe('planCharges (#914)', () => {
  it('lowers the first charge by the credit, then charges the full price', () => {
    expect(
      planCharges({
        amountCents: 10_800,
        creditCents: 4_642,
        cadence: 'monthly',
        startsOn: '2026-12-14',
        share: { bps: null, amountCents: 1_000 },
      }),
    ).toEqual([
      {
        date: '2026-12-14',
        chargedCents: 6_158,
        creditCents: 4_642,
        shareCents: 1_000,
        past: false,
      },
      {
        date: '2027-01-14',
        chargedCents: 10_800,
        creditCents: 0,
        shareCents: 1_000,
        past: false,
      },
      {
        date: '2027-02-14',
        chargedCents: 10_800,
        creditCents: 0,
        shareCents: 1_000,
        past: false,
      },
    ])
  })

  it('spreads a large credit over several weekly charges, half shared', () => {
    const charges = planCharges({
      amountCents: 1_000,
      creditCents: 1_500,
      cadence: 'weekly',
      startsOn: '2026-12-01',
      share: { bps: 5_000, amountCents: null },
    })
    expect(charges.map((c) => [c.date, c.chargedCents, c.shareCents])).toEqual([
      ['2026-12-01', 0, 0],
      ['2026-12-08', 500, 250],
      ['2026-12-15', 1_000, 500],
    ])
  })

  it('shows a plan dated back: the past month paid by the credit first', () => {
    const charges = planCharges({
      amountCents: 10_800,
      creditCents: 15_442,
      cadence: 'monthly',
      startsOn: '2026-11-14',
      share: null,
      today: '2026-12-10',
    })
    expect(charges.map((c) => [c.date, c.chargedCents, c.past])).toEqual([
      ['2026-11-14', 0, true],
      ['2026-12-14', 6_158, false],
      ['2027-01-14', 10_800, false],
      ['2027-02-14', 10_800, false],
    ])
  })
})
