import { describe, expect, it, vi } from 'vitest'
import { entryWords, savedLink } from './prepared-entry'
import { NotSharedError, saveEntry } from './save-entry'
import type { SavedEntry } from './save-entry'

const NOW = '2026-11'
const TODAY = '2026-11-21'
const LEA = { personId: 'lea', name: 'Léa', amountCents: 1_550 }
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
  label: null,
  date: null,
  isMoneyIn: false,
  shares: [],
  isUsualShare: false,
  transactionId: null,
  items: [],
  ...rest,
})
const shop = (rest: Partial<SavedEntry<string>> = {}) =>
  entry({
    kind: 'operation',
    name: 'Courses',
    categoryId: 'c1',
    accountId: 'a1',
    accountName: 'Compte Démo',
    amountCents: 3_100,
    date: '2026-11-20',
    ...rest,
  })
const repaid = (rest: Partial<SavedEntry<string>> = {}) =>
  entry({
    kind: 'repayment',
    name: 'Léa',
    amountCents: 1_550,
    date: TODAY,
    isMoneyIn: true,
    shares: [LEA],
    items: [{ receivableId: 'r1', amountCents: 1_550 }],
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
    [shop(), '31 €', 'hier, sur Compte Démo'],
    [
      shop({ date: '2025-03-01', shares: [LEA] }),
      '31 €',
      'le 1er mars 2025, sur Compte Démo, dont 15,50 € pour Léa',
    ],
    [
      shop({ kind: 'share', date: '2026-11-05', shares: [LEA] }),
      '15,50 €',
      'pour Léa, sur 31 € le 5 novembre',
    ],
    [
      shop({ kind: 'share', shares: [{ ...LEA, personId: null }] }),
      '15,50 €',
      'pour Léa, nouveau contact, sur 31 € hier',
    ],
    [repaid(), '15,50 €', 'aujourd’hui, sans virement'],
    [
      repaid({ transactionId: 't1', date: '2026-11-18' }),
      '15,50 €',
      'par le virement du 18 novembre',
    ],
    [
      repaid({ transactionId: 't1', date: '2026-11-20' }),
      '15,50 €',
      'par le virement d’hier',
    ],
  ])('%#', (one, figure, under) => {
    const words = entryWords(one, TODAY)
    expect([plain(words.figure), plain(words.under)]).toEqual([figure, under])
  })
})

describe('saving it', () => {
  const writes = () => ({
    budget: vi.fn(() => Promise.resolve()),
    envelope: vi.fn(() => Promise.resolve({ id: 'e1' })),
    move: vi.fn(() => Promise.resolve()),
    operation: vi.fn(() => Promise.resolve({ id: 't9' })),
    share: vi.fn(() => Promise.resolve()),
    repayment: vi.fn(() => Promise.resolve()),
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

  it('adds the operation, then shares it', async () => {
    const to = writes()
    const one = shop({ label: 'Halles', shares: [LEA] })
    expect(await saveEntry(one, to)).toBe('/transactions')
    expect(to.operation).toHaveBeenCalledWith({
      amountCents: 3_100,
      direction: 'out',
      categoryId: 'c1',
      bookingDate: '2026-11-20',
      label: 'Halles',
      accountId: 'a1',
    })
    expect(to.share).toHaveBeenCalledWith('t9', {
      shares: [{ contactId: 'lea', amountCents: 1_550 }],
    })
  })

  it('leaves a usual sharing to its category', async () => {
    const to = writes()
    await saveEntry(shop({ shares: [LEA], isUsualShare: true }), to)
    expect(to.share).not.toHaveBeenCalled()
  })

  it('says when it is added but not shared', async () => {
    const to = { ...writes(), share: () => Promise.reject(new Error('no')) }
    await expect(saveEntry(shop({ shares: [LEA] }), to)).rejects.toBeInstanceOf(
      NotSharedError,
    )
  })

  it('shares an expense, with someone new too', async () => {
    const to = writes()
    const one = shop({ kind: 'share', transactionId: 't1', shares: [LEA] })
    expect(await saveEntry(one, to)).toBe('/owed/lea')
    const other = { ...one, shares: [{ ...LEA, personId: null }] }
    expect(await saveEntry(other, to)).toBe('/owed')
    expect(to.share.mock.calls).toEqual([
      ['t1', { shares: [{ contactId: 'lea', amountCents: 1_550 }] }],
      ['t1', { shares: [{ contactName: 'Léa', amountCents: 1_550 }] }],
    ])
  })

  it('notes a repayment, by its transfer or without', async () => {
    const to = writes()
    expect(await saveEntry(repaid(), to)).toBe('/owed/lea')
    await saveEntry(repaid({ transactionId: 't1' }), to)
    const items = [{ receivableId: 'r1', amountCents: 1_550 }]
    expect(to.repayment.mock.calls).toEqual([
      [{ paidOn: TODAY, items }],
      [{ transactionId: 't1', items }],
    ])
  })

  it('opens an operation in its month', () => {
    expect(savedLink('/transactions', shop()).operations).toMatchObject({
      month: '2026-11',
      q: 'Courses',
    })
    expect(savedLink('/budget', entry({})).operations).toBeNull()
  })

  it.each([
    entry({ kind: 'budget', from: null }),
    entry({ kind: 'top_up' }),
    shop({ accountId: null }),
    shop({ kind: 'share', shares: [LEA] }),
    shop({ kind: 'share', transactionId: 't1' }),
    repaid({ items: [] }),
  ])('never says saved when nothing was sent, %#', async (one) => {
    const to = writes()
    await expect(saveEntry(one, to)).rejects.toThrow()
    for (const write of Object.values(to)) expect(write).not.toHaveBeenCalled()
  })
})
