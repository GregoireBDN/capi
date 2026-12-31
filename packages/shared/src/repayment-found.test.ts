import { describe, expect, it } from 'vitest'
import { chargesPaid, foundCents, foundWords } from './repayment-found'

/** Synthetic data only. */
const repaid = {
  contactName: 'Camille',
  direction: 'owed_to_me' as const,
  amountCents: 5_000,
  links: [{ amountCents: 3_000 }, { amountCents: 1_050 }],
  charges: [],
}
const charge = {
  recurringItemId: 'r1',
  month: '2026-12',
  expectedCents: 1_500,
  receivedCents: 500,
}
const ahead = { ...repaid, links: [], charges: [charge] }
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('a repayment found', () => {
  it('pays what it is linked to', () => {
    expect(foundCents(repaid)).toBe(4_050)
    const words = foundWords(repaid)
    expect(words).toMatchObject({ name: 'Camille', key: 'C’est remboursé' })
    expect(plain(words.said(4_050))).toBe('40,50 € remboursés · Camille')
    expect(plain(words.said(4_000))).toBe('40 € remboursés · Camille')
  })

  it('pays charges ahead, whole', () => {
    expect(foundCents(ahead)).toBe(5_000)
    expect(chargesPaid(ahead.charges)).toEqual([
      { recurringItemId: 'r1', month: '2026-12', amountCents: 1_000 },
    ])
    const words = foundWords(ahead)
    expect(words.key).toBe('C’est réglé d’avance')
    expect(plain(words.said(1_000))).toBe('Réglé d’avance · 10,00 €, Camille')
  })

  it('says who the owner pays back', () => {
    expect(foundWords({ ...repaid, direction: 'i_owe' }).name).toBe(
      'Pour Camille',
    )
  })
})
