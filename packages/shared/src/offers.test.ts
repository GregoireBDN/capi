import { describe, expect, it } from 'vitest'
import {
  centsText,
  firstParts,
  offerChoices,
  offerItems,
  offerWhere,
  partLimit,
  partShares,
  signedOffer,
  steppedPart,
  toggledPart,
  typedPart,
} from './offers'
import type { OfferItem } from './offers'

const offer = (amountCents: number, envelopes: [string, number][]) => ({
  transaction: {
    transactionId: 't',
    accountId: 'acc',
    bookingDate: '2026-11-28',
    amountCents,
    label: 'Synthetic label',
    counterpartAccountId: 'other',
  },
  envelopes: envelopes.map(([envelopeId, cents]) => ({
    envelopeId,
    name: envelopeId,
    amountCents: cents,
  })),
})
const saving: OfferItem = {
  kind: 'saving',
  offer: offer(300_00, [
    ['a', 150_00],
    ['b', 60_00],
  ]),
}
const expense: OfferItem = {
  kind: 'expense',
  offer: offer(-80_00, [
    ['a', 50_00],
    ['b', 200_00],
  ]),
}
const names = (id: string | null) => (id === 'acc' ? 'Livret' : 'Courant')

describe('« À ranger »', () => {
  it('lists savings, transfers, then expenses', () => {
    const items = offerItems({
      savings: [saving.offer],
      transfers: [],
      expenses: [expense.offer],
    })
    expect(items.map((item) => item.kind)).toEqual(['saving', 'expense'])
  })

  it('says the amount signed and where it happened', () => {
    expect(signedOffer(saving)).toMatch(/^\+300/)
    expect(signedOffer(expense)).toMatch(/^−80/)
    expect(offerWhere(saving, names)).toBe('Livret')
    expect(offerWhere(expense, names)).toBe('Synthetic label')
    expect(offerWhere({ ...expense, kind: 'transfer' }, names)).toBe(
      'Livret → Courant',
    )
  })

  it('opens money in on the split key, money out on one envelope', () => {
    expect([...firstParts(saving)]).toEqual([
      ['a', 150_00],
      ['b', 60_00],
    ])
    // The first that holds it all.
    expect([...firstParts(expense)]).toEqual([['b', 80_00]])
    // None holds it all: the one that holds the most, as far as it holds.
    const short: OfferItem = {
      kind: 'expense',
      offer: offer(-500_00, [
        ['a', 50_00],
        ['b', 200_00],
      ]),
    }
    expect([...firstParts(short)]).toEqual([['b', 200_00]])
  })

  it('offers every envelope for money in, the holders for money out', () => {
    expect(offerChoices(saving, ['c', 'a'])).toEqual(['a', 'b', 'c'])
    expect(offerChoices(expense, ['c', 'a'])).toEqual(['a', 'b'])
  })

  it('never gives more than the amount, nor than an envelope holds', () => {
    const parts = firstParts(saving)
    expect(partLimit(saving, parts, 'c')).toBe(90_00)
    expect(partLimit(saving, parts, 'a')).toBe(240_00)
    expect(partLimit(expense, firstParts(expense), 'a')).toBe(50_00)
    expect(typedPart(saving, parts, { id: 'a', cents: 999_00 }).get('a')).toBe(
      240_00,
    )
  })

  it('adds or drops an envelope for money in, swaps it for money out', () => {
    const parts = firstParts(saving)
    expect(toggledPart(saving, parts, 'c').get('c')).toBe(90_00)
    expect(toggledPart(saving, parts, 'a').has('a')).toBe(false)
    expect([...toggledPart(expense, firstParts(expense), 'a')]).toEqual([
      ['a', 50_00],
    ])
  })

  it('steps a part by ten euros, in, out and never past its limit', () => {
    const parts = firstParts(saving)
    const plus = steppedPart(saving, parts, { id: 'c', direction: 1 })
    expect(plus.get('c')).toBe(90_00)
    expect(steppedPart(saving, plus, { id: 'c', direction: 1 }).get('c')).toBe(
      90_00,
    )
    expect(
      steppedPart(saving, parts, { id: 'b', direction: -1 }).get('b'),
    ).toBe(50_00)
    const little = new Map([['a', 5_00]])
    expect(
      steppedPart(saving, little, { id: 'a', direction: -1 }).has('a'),
    ).toBe(false)
  })

  it('sends the parts above zero', () => {
    expect(
      partShares(
        new Map([
          ['a', 100],
          ['b', 0],
        ]),
      ),
    ).toEqual([{ envelopeId: 'a', amountCents: 100 }])
  })

  it('writes cents as the amount field shows them', () => {
    expect(centsText(120_00)).toBe('120')
    expect(centsText(12_50)).toBe('12,50')
  })
})
