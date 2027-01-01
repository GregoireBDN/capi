import { describe, expect, it } from 'vitest'
import {
  partBody,
  partCents,
  partFor,
  partMissing,
  partSlices,
  partText,
  savedPart,
  sharedNames,
  shareText,
  usualPart,
  withWhom,
} from './charge-part'

/** Synthetic data only. */
const camille = { contactId: 'c1', contactName: 'Camille' }
const contacts = [
  { id: 'c1', usualShareBps: 4_000 },
  { id: 'c2', usualShareBps: 5_000 },
]
const plain = (text: string | null) => text?.replace(/\s/g, ' ')

describe('the part of each charge', () => {
  it('starts from the usual part of the person picked', () => {
    const picked = partFor({ contactId: 'c1', name: 'Camille' }, null, contacts)
    expect(partBody(picked)).toEqual({ bps: 4_000 })
    // A new name has none yet: half.
    expect(partFor({ contactId: null, name: 'Léa' }, null, contacts).bps).toBe(
      5_000,
    )
  })

  it('keeps what is saved for the person it is shared with', () => {
    const share = { ...camille, bps: 3_000, amountCents: null }
    const pick = (contactId: string) =>
      partFor({ contactId, name: '' }, share, contacts)
    expect(pick('c1').bps).toBe(3_000)
    expect(pick('c2').bps).toBe(5_000)
    const fixed = savedPart({ ...camille, bps: null, amountCents: 550 })
    expect(partBody(fixed)).toEqual({ amountCents: 550 })
    expect(plain(partText(fixed))).toBe('5,50 €')
  })

  it('is never more than the charge, a missing amount is said', () => {
    const typed = (amount: string) => ({
      ...usualPart(),
      how: 'amount' as const,
      amount,
    })
    expect(partCents(typed('20'), 1_299)).toBe(1_299)
    expect(partMissing(typed(''))).toBe(true)
    expect(partMissing(usualPart())).toBe(false)
    expect(partCents(usualPart(4_000), 1_299)).toBe(520)
    expect(
      partSlices(usualPart(4_000), 'Camille', 1_299).map(({ text }) =>
        plain(text),
      ),
    ).toEqual(['Toi 7,79 €', 'Camille 5,20 €'])
  })
})

describe('who shares an item', () => {
  const alone = {
    share: null,
    categoryParts: [],
    ownMonthlyEquivalentCents: 6_000,
  }
  const part = (contactName: string, bps: number) => ({ contactName, bps })

  it('says nothing when nobody does', () => {
    expect(withWhom(alone)).toBeNull()
    expect(shareText(alone)).toBeNull()
  })

  it('says its own share, a percentage or an amount', () => {
    const own = { ...camille, bps: 4_000, amountCents: null }
    expect(plain(shareText({ ...alone, share: own }))).toBe(
      'Partagé avec Camille · ta part 60 % · 60,00 € / mois',
    )
    const fixed = { ...camille, bps: null, amountCents: 1_000 }
    expect(plain(shareText({ ...alone, share: fixed }))).toBe(
      'Partagé avec Camille · 10,00 € pour Camille · 60,00 € / mois',
    )
  })

  it('says the people of its category when it follows it', () => {
    const item = {
      ...alone,
      categoryParts: [part('Camille', 3_000), part('Alex', 3_000)],
    }
    expect(sharedNames(item)).toEqual(['Camille', 'Alex'])
    expect(plain(withWhom(item))).toBe(
      'Avec Camille et Alex · ta part 60,00 € / mois',
    )
    expect(plain(shareText(item))).toBe(
      'Partagé avec Camille et Alex · ta part 40 % · 60,00 € / mois',
    )
  })
})
