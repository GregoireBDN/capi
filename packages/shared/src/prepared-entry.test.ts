import { describe, expect, it, vi } from 'vitest'
import { entryWords, saveEntry } from './prepared-entry'
import type { SavedEntry } from './prepared-entry'

const NOW = '2026-11'
const entry = (rest: Partial<SavedEntry<string>>): SavedEntry<string> => ({
  kind: 'envelope',
  name: 'Japon',
  icon: 'plane',
  color: '#0284c7',
  categoryId: null,
  categoryIds: ['travel'],
  envelopeId: null,
  accountId: null,
  accountName: null,
  amountCents: 200_000,
  monthlyCents: 25_000,
  beforeCents: null,
  dueDate: '2027-06-30',
  from: null,
  ...rest,
})
/** Spaces as they are typed. */
const plain = (text: string | null) => text?.replace(/\s/g, ' ')

describe('what the card says', () => {
  it.each([
    [entry({}), '2 000 €', 'pour juin 2027, 250 € par mois'],
    [
      entry({ dueDate: '2027-06-15' }),
      '2 000 €',
      'pour le 15 juin 2027, 250 € par mois',
    ],
    [
      entry({ amountCents: null, monthlyCents: null, dueDate: null }),
      undefined,
      undefined,
    ],
    [
      entry({
        kind: 'budget',
        amountCents: 35_055,
        beforeCents: 30_000,
        from: NOW,
      }),
      '350,55 €',
      'par mois, au lieu de 300 €',
    ],
    [
      entry({
        kind: 'budget',
        amountCents: 30_000,
        beforeCents: 30_000,
        from: '2027-03',
      }),
      '300 €',
      'par mois, dès mars 2027',
    ],
    [
      entry({ kind: 'top_up', amountCents: 5_000, accountName: 'Livret Démo' }),
      '50 €',
      'depuis Livret Démo',
    ],
  ])('%#', (one, figure, under) => {
    const words = entryWords(one, NOW)
    expect([plain(words.figure), plain(words.under)]).toEqual([figure, under])
  })
})

describe('saving it', () => {
  const writes = () => ({
    budget: vi.fn(() => Promise.resolve()),
    envelope: vi.fn(() => Promise.resolve({ id: 'e1' })),
    move: vi.fn(() => Promise.resolve()),
  })

  it('creates the envelope, and gives its page', async () => {
    const to = writes()
    expect(await saveEntry(entry({}), to)).toBe('/envelopes/e1')
    expect(to.envelope).toHaveBeenCalledWith({
      name: 'Japon',
      icon: 'plane',
      color: '#0284c7',
      targetCents: 200_000,
      dueDate: '2027-06-30',
      categoryIds: ['travel'],
    })
  })

  it('sets the budget from its month', async () => {
    const to = writes()
    const one = entry({ kind: 'budget', categoryId: 'c1', from: '2027-03' })
    expect(await saveEntry(one, to)).toBe('/budget')
    expect(to.budget).toHaveBeenCalledWith({
      categoryId: 'c1',
      month: '2027-03',
      cents: 200_000,
    })
  })

  it('puts money aside from its account', async () => {
    const to = writes()
    const one = entry({ kind: 'top_up', envelopeId: 'e2', accountId: 'a1' })
    expect(await saveEntry(one, to)).toBe('/envelopes/e2')
    expect(to.move).toHaveBeenCalledWith({
      accountId: 'a1',
      fromEnvelopeId: null,
      toEnvelopeId: 'e2',
      amountCents: 200_000,
    })
  })

  it('never says saved when nothing was sent', async () => {
    await expect(
      saveEntry(entry({ kind: 'budget', from: null }), writes()),
    ).rejects.toThrow()
  })
})
