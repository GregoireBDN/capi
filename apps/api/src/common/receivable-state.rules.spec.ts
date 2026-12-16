import { describe, expect, it } from 'vitest'
import { leftCents, receivableState } from './receivable-state.rules'

describe('receivable state', () => {
  it('is open while something is left to claim', () => {
    const share = { amountCents: 5_000, repaidCents: 2_000, forgivenCents: 0 }
    expect(receivableState(share)).toBe('open')
    expect(leftCents(share)).toBe(3_000)
  })

  it('is repaid once paid back whole', () => {
    const share = { amountCents: 5_000, repaidCents: 5_000, forgivenCents: 0 }
    expect(receivableState(share)).toBe('repaid')
    expect(leftCents(share)).toBe(0)
  })

  it('is forgiven once nothing is left and some was let go', () => {
    const share = {
      amountCents: 5_000,
      repaidCents: 1_000,
      forgivenCents: 4_000,
    }
    expect(receivableState(share)).toBe('forgiven')
  })

  it('never owes less than nothing', () => {
    const share = { amountCents: 5_000, repaidCents: 6_000, forgivenCents: 0 }
    expect(leftCents(share)).toBe(0)
    expect(receivableState(share)).toBe('repaid')
  })
})
