import { BadRequestException } from '@nestjs/common'
import { describe, expect, it } from 'vitest'
import {
  attributeSpend,
  expenseSpendCents,
  transferCarryCents,
} from './attribution.rules'

describe('attributeSpend', () => {
  it('attributes what an envelope paid to the lines in order, each at most its part', () => {
    expect(
      attributeSpend(-12_000, [
        { categoryId: 'food', amountCents: -5_000 },
        { categoryId: 'refund', amountCents: 1_000 },
        { categoryId: 'hotel', amountCents: -10_000 },
      ]),
    ).toEqual([
      { categoryId: 'food', paidCents: 5_000 },
      { categoryId: 'hotel', paidCents: 7_000 },
    ])
  })

  it('caps it by the lines when a share was added since', () => {
    expect(
      attributeSpend(-10_000, [{ categoryId: 'food', amountCents: -6_000 }]),
    ).toEqual([{ categoryId: 'food', paidCents: 6_000 }])
  })

  it('gives back on a refund', () => {
    expect(
      attributeSpend(2_000, [{ categoryId: 'food', amountCents: 2_000 }]),
    ).toEqual([{ categoryId: 'food', paidCents: -2_000 }])
  })

  it('adds up two lines of one category, in first-seen order', () => {
    expect(
      attributeSpend(-9_000, [
        { categoryId: 'food', amountCents: -2_000 },
        { categoryId: null, amountCents: -3_000 },
        { categoryId: 'food', amountCents: -4_000 },
      ]),
    ).toEqual([
      { categoryId: 'food', paidCents: 6_000 },
      { categoryId: null, paidCents: 3_000 },
    ])
  })

  it('leaves its input untouched', () => {
    const lines = Object.freeze([
      Object.freeze({ categoryId: 'food', amountCents: -2_000 }),
    ])
    expect(attributeSpend(-1_000, lines)).toEqual([
      { categoryId: 'food', paidCents: 1_000 },
    ])
  })
})

describe('expenseSpendCents', () => {
  it('pays as much as the envelope holds, up to the owner part', () => {
    expect(
      expenseSpendCents({
        amountCents: -10_000,
        ownCents: -5_000,
        heldCents: 8_000,
      }),
    ).toBe(-5_000)
    expect(
      expenseSpendCents({
        amountCents: -10_000,
        ownCents: -5_000,
        heldCents: 3_000,
      }),
    ).toBe(-3_000)
  })

  it('pays the amount asked', () => {
    expect(
      expenseSpendCents({
        amountCents: -10_000,
        ownCents: -10_000,
        askedCents: 2_500,
        heldCents: 8_000,
      }),
    ).toBe(-2_500)
  })

  it('gives a refund back whole, whatever the envelope holds', () => {
    expect(
      expenseSpendCents({ amountCents: 4_000, ownCents: 4_000, heldCents: 0 }),
    ).toBe(4_000)
  })

  it('refuses an expense with nothing of the owner on it', () => {
    expect(() =>
      expenseSpendCents({ amountCents: -4_000, ownCents: 0, heldCents: 9_000 }),
    ).toThrow('Nothing of this expense is yours to pay')
  })

  it('refuses more than the owner part, more than held, or nothing', () => {
    const base = { amountCents: -10_000, ownCents: -5_000, heldCents: 4_000 }
    expect(() => expenseSpendCents({ ...base, askedCents: 6_000 })).toThrow(
      'More than your part of the expense',
    )
    expect(() => expenseSpendCents({ ...base, askedCents: 4_500 })).toThrow(
      'More than the envelope holds on this account',
    )
    expect(() => expenseSpendCents({ ...base, heldCents: 0 })).toThrow(
      BadRequestException,
    )
  })
})

describe('transferCarryCents', () => {
  it('carries as much as the envelope holds, up to the transfer', () => {
    expect(transferCarryCents({ amountCents: -3_000, heldCents: 5_000 })).toBe(
      3_000,
    )
    expect(transferCarryCents({ amountCents: -3_000, heldCents: 1_000 })).toBe(
      1_000,
    )
  })

  it('refuses more than the transfer or than held', () => {
    expect(() =>
      transferCarryCents({
        amountCents: -3_000,
        askedCents: 3_500,
        heldCents: 9_000,
      }),
    ).toThrow('More than the transfer')
    expect(() =>
      transferCarryCents({
        amountCents: -3_000,
        askedCents: 2_000,
        heldCents: 1_000,
      }),
    ).toThrow('More than the envelope holds on this account')
  })
})
