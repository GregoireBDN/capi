import { describe, expect, it } from 'vitest'
import {
  changeCut,
  changeKey,
  cutsLeft,
  cutSteps,
  freeShare,
  FULL_BP,
  keyExample,
  keyExampleFree,
  keyFree,
  keyShares,
  moveBetweenError,
  splitKeySummary,
} from './account-envelopes'
import { formatBasisPoints } from './envelopes'

describe('an account’s envelopes', () => {
  it('gives « Libre » its share of the balance', () => {
    expect(freeShare({ freeCents: 250_00, balanceCents: 1_000_00 })).toBe(2_500)
    expect(freeShare({ freeCents: -50_00, balanceCents: 1_000_00 })).toBe(0)
    expect(freeShare({ freeCents: null, balanceCents: 1_000_00 })).toBeNull()
    expect(freeShare({ freeCents: 10, balanceCents: 0 })).toBeNull()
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
