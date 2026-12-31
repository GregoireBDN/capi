import { describe, expect, it } from 'vitest'
import { followedPrices } from './split-merged.rules'

const charge = (date: string, amountCents: number) => ({ date, amountCents })

describe('followedPrices', () => {
  it('puts the price paid regularly before a later single payment', () => {
    expect(
      followedPrices([
        charge('2026-09-21', 299),
        charge('2026-10-21', 299),
        charge('2026-10-28', 9_900),
      ]),
    ).toEqual([299, 9_900])
  })

  it('takes the current price, not the one paid the most often', () => {
    expect(
      followedPrices([
        charge('2026-06-21', 99),
        charge('2026-07-21', 99),
        charge('2026-08-21', 99),
        charge('2026-09-21', 299),
        charge('2026-10-21', 299),
      ]),
    ).toEqual([299, 99])
  })

  it('has no price without a charge', () => {
    expect(followedPrices([])).toEqual([])
  })
})
