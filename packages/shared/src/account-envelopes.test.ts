import { describe, expect, it } from 'vitest'
import {
  balanceSplit,
  changeCut,
  changeKey,
  cutsLeft,
  cutSteps,
  FULL_BP,
  keyExample,
  keyExampleFree,
  keyFree,
  keyShares,
  moveBetweenError,
  splitKeySummary,
} from './account-envelopes'
import { formatBasisPoints } from './envelopes'
import { formatWholeEuros } from './money'

describe('an account’s envelopes', () => {
  it('cuts the balance between the envelopes, « Libre » last', () => {
    const trip = { name: 'Vacances', amountCents: 250_00 }
    const empty = { name: 'Vide', amountCents: 0 }
    const split = balanceSplit({
      envelopes: [empty, trip],
      freeCents: 750_00,
    })
    expect(split?.parts).toEqual([
      { envelope: trip, index: 1, cents: 250_00 },
      { envelope: null, index: 2, cents: 750_00 },
    ])
    expect(split?.freeCents).toBe(750_00)
    expect(split?.label).toBe(
      `Vacances ${formatWholeEuros(250_00)}, Libre ${formatWholeEuros(750_00)}`,
    )
  })

  it('draws no « Libre » under the envelopes, nothing without any', () => {
    const trip = { name: 'Vacances', amountCents: 250_00 }
    expect(
      balanceSplit({ envelopes: [trip], freeCents: -50_00 })?.parts,
    ).toHaveLength(1)
    expect(balanceSplit({ envelopes: [], freeCents: 750_00 })).toBeNull()
    expect(balanceSplit({ envelopes: [trip], freeCents: null })).toBeNull()
  })

  it('says the key in a few words', () => {
    expect(splitKeySummary({ freeBasisPoints: 8_000 })).toBe(
      `${formatBasisPoints(2_000)} mis de côté`,
    )
    expect(splitKeySummary({ freeBasisPoints: 0 })).toBe(
      `${formatBasisPoints(FULL_BP)} mis de côté`,
    )
    expect(splitKeySummary({ freeBasisPoints: FULL_BP })).toBe(
      'tout reste libre',
    )
  })

  it('moves a share of the key, never past what is libre', () => {
    const key = new Map([
      ['a', 6_000],
      ['b', 3_800],
    ])
    expect(keyFree(key)).toBe(200)
    expect(changeKey(key, 'a', 500).get('a')).toBe(6_200)
    expect(changeKey(key, 'b', -500).get('b')).toBe(3_300)
    expect(changeKey(new Map([['a', 300]]), 'a', -500).has('a')).toBe(false)
    expect(keyShares(changeKey(key, 'c', 500))).toContainEqual({
      envelopeId: 'c',
      basisPoints: 200,
    })
  })

  it('shows the key on a saving of 300 €', () => {
    const key = new Map([
      ['a', 3_333],
      ['b', 3_333],
    ])
    expect(keyExample(3_333)).toBe(9_999)
    expect(keyExampleFree(key)).toBe(30_000 - 2 * 9_999)
  })

  it('takes what is missing from the envelopes picked, no more', () => {
    const none = new Map<string, number>()
    const a = { id: 'a', heldCents: 1_500, up: true, missingCents: 2_300 }
    const once = changeCut(none, a)
    expect(once.get('a')).toBe(1_000)
    // The keys say what a tap really takes, the last time less.
    expect(cutSteps(once, a)).toEqual({ less: 1_000, more: 500 })
    const twice = changeCut(once, a)
    // Never more than it holds.
    expect(twice.get('a')).toBe(1_500)
    const b = { id: 'b', heldCents: 9_000, up: true, missingCents: 2_300 }
    const all = changeCut(twice, b)
    // Never more than what is missing.
    expect(all.get('b')).toBe(800)
    expect(cutsLeft(all, 2_300)).toBe(0)
    expect(changeCut(all, { ...b, up: false }).get('b')).toBe(0)
  })

  it('says why a move cannot be done', () => {
    const move = { from: 'a', to: 'free', cents: 500, availableCents: 1_000 }
    expect(moveBetweenError(move)).toBeNull()
    expect(moveBetweenError({ ...move, to: null })).toBe(
      'Choisissez d’où et vers où.',
    )
    expect(moveBetweenError({ ...move, cents: null })).toBe(
      'Indiquez un montant.',
    )
    expect(moveBetweenError({ ...move, cents: 2_000 })).toMatch(
      /^Au plus 10,00/,
    )
  })
})
