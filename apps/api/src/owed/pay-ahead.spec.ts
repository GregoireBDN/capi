import { describe, expect, it } from 'vitest'
import { spread } from './pay-ahead.service'

describe('spread (#1070)', () => {
  it('fills the items in their order, the last one in part, and keeps the rest', () => {
    const left = (cents: number) => cents
    expect(spread(2_000, [500, 1_000, 1_500], left)).toEqual({
      parts: [
        { item: 500, amountCents: 500 },
        { item: 1_000, amountCents: 1_000 },
        { item: 1_500, amountCents: 500 },
      ],
      restCents: 0,
    })
    expect(spread(700, [0, 300], left)).toEqual({
      parts: [{ item: 300, amountCents: 300 }],
      restCents: 400,
    })
  })
})
