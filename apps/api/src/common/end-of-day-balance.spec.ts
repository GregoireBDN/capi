import { describe, expect, it } from 'vitest'
import { endOfDayBalance } from './end-of-day-balance'

// Synthetic data only: fake amounts and balances.

describe('endOfDayBalance', () => {
  it('finds the last balance of a day in any order', () => {
    // 10_000 → 9_610 → 10_610 → 10_220
    const day = [
      { amountCents: -390, balanceAfterCents: 10_220 },
      { amountCents: -390, balanceAfterCents: 9_610 },
      { amountCents: 1_000, balanceAfterCents: 10_610 },
    ]
    expect(endOfDayBalance(day)).toBe(10_220)
    expect(endOfDayBalance([...day].reverse())).toBe(10_220)
  })

  it('handles identical rows and zero amounts', () => {
    expect(
      endOfDayBalance([
        { amountCents: -390, balanceAfterCents: 9_610 },
        { amountCents: -390, balanceAfterCents: 9_220 },
        { amountCents: 0, balanceAfterCents: 9_220 },
      ]),
    ).toBe(9_220)
    expect(
      endOfDayBalance([
        { amountCents: 0, balanceAfterCents: 5_000 },
        { amountCents: 0, balanceAfterCents: 5_000 },
      ]),
    ).toBe(5_000)
  })

  it('returns null when the balances do not chain', () => {
    expect(
      endOfDayBalance([
        { amountCents: -100, balanceAfterCents: 9_900 },
        { amountCents: -100, balanceAfterCents: 5_000 },
      ]),
    ).toBeNull()
    expect(
      endOfDayBalance([
        { amountCents: -500, balanceAfterCents: 9_500 },
        { amountCents: 500, balanceAfterCents: 10_000 },
      ]),
    ).toBeNull()
  })
})
