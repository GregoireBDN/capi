import { afterEach, describe, expect, it } from 'vitest'
import { applyDiscreet } from './discreet'
import { spokenAnswer } from './spoken-answer'
import type { SpokenReply } from './spoken-answer'

/** A synthetic answer. */
const reply = (rest: Partial<SpokenReply> = {}): SpokenReply => ({
  shape: 'figure',
  title: 'Courses',
  amountCents: 12_050,
  words: null,
  caption: 'dépensés en décembre',
  gauge: null,
  rows: [],
  note: null,
  choices: [],
  read: { unused: [] },
  link: null,
  ...rest,
})
const shop = (name: string, amountCents: number) => ({
  kind: 'shop',
  name,
  amountCents,
  date: null,
})

afterEach(() => applyDiscreet(false))

/** A prepared entry with nothing said yet. */
const nothing = {
  accountName: null,
  amountCents: null,
  monthlyCents: null,
  beforeCents: null,
  dueDate: null,
  from: null,
  date: null,
  isMoneyIn: false,
  shares: [],
  transactionId: null,
  cadence: null,
  categoryName: null,
  beforeName: null,
  carName: null,
  km: null,
  habitId: null,
  billCents: null,
}

describe('spokenAnswer', () => {
  it('says the figure and what it is', () => {
    expect(spokenAnswer(reply())).toBe(
      'Courses. cent vingt euros cinquante dépensés en décembre.',
    )
    expect(
      spokenAnswer(reply({ words: '12 fois', caption: 'en décembre' })),
    ).toBe('Courses. 12 fois, cent vingt euros cinquante en décembre.')
  })

  it('says a budget out of its total', () => {
    expect(
      spokenAnswer(reply({ gauge: { usedCents: 5_000, totalCents: 20_000 } })),
    ).toContain('cinquante euros sur deux cents euros.')
  })

  it('never reads a list to its end', () => {
    const rows = ['Lidl', 'Auchan', 'Picard', 'Biocoop', 'Casino'].map(
      (name, at) => shop(name, 1_000 * (at + 1)),
    )
    const said = spokenAnswer(reply({ rows }))
    expect(said).toContain('Picard, trente euros. Et 2 autres.')
    expect(said).not.toContain('Biocoop')
    expect(spokenAnswer(reply({ rows: rows.slice(0, 4) }))).toMatch(
      /Et 1 autre\.$/,
    )
  })

  it('leaves the operations under a figure to the eyes', () => {
    const paid = { ...shop('Lidl', -1_000), kind: 'operation' }
    const rows = [{ ...paid, date: '2026-12-01' }]
    expect(spokenAnswer(reply({ rows }))).not.toContain('Lidl')
    expect(
      spokenAnswer(reply({ amountCents: null, caption: null, rows })),
    ).toMatch(/Lidl, premier décembre( 2026)?, moins dix euros\./)
  })

  it('says what was left out, and the choices', () => {
    expect(
      spokenAnswer(
        reply({
          shape: 'choices',
          title: 'Vous voulez savoir ?',
          amountCents: null,
          caption: null,
          choices: [{ label: 'Mes dépenses' }, { label: 'Mon budget' }],
          read: { unused: ['en ligne'] },
        }),
      ),
    ).toBe('Vous voulez savoir ? Mes dépenses, Mon budget. Sans en ligne.')
  })

  it('says what it prepared', () => {
    expect(
      spokenAnswer(
        reply({
          shape: 'prepared',
          amountCents: null,
          caption: null,
          prepared: {
            ...nothing,
            kind: 'budget',
            amountCents: 35_000,
            beforeCents: 30_000,
            from: '2026-12',
          },
        }),
        '2026-12-16',
      ),
    ).toBe(
      'Courses. Budget. trois cent cinquante euros, par mois, au lieu de trois cents euros.',
    )
  })

  it('says an operation shared with someone', () => {
    expect(
      spokenAnswer(
        reply({
          shape: 'prepared',
          amountCents: null,
          caption: null,
          prepared: {
            ...nothing,
            kind: 'operation',
            accountName: 'Compte Démo',
            amountCents: 3_100,
            date: '2026-12-01',
            shares: [{ personId: 'lea', name: 'Léa', amountCents: 1_550 }],
          },
        }),
        '2026-12-16',
      ),
    ).toBe(
      'Courses. Dépense. trente et un euros, le premier décembre, sur Compte Démo, dont quinze euros cinquante pour Léa.',
    )
  })

  it('says a trip, a subscription that ends, what someone paid', () => {
    const said = (prepared: object, title = 'Courses') =>
      spokenAnswer(
        reply({
          shape: 'prepared',
          title,
          amountCents: null,
          caption: null,
          prepared: { ...nothing, kind: 'trip', ...prepared },
        }),
        '2026-12-16',
      )
    const trip = {
      amountCents: 960,
      km: 120,
      carName: 'Scénic',
      date: '2026-12-15',
    }
    expect(said(trip, 'Trajet de Léa')).toBe(
      'Trajet de Léa. Trajet. 120 kilomètres, hier, Scénic, soit neuf euros soixante.',
    )
    const ends = {
      kind: 'cancellation',
      amountCents: 1_300,
      cadence: 'monthly',
      date: '2027-01-05',
    }
    expect(said(ends, 'Streamflix')).toBe(
      'Streamflix. Abonnement. treize euros, par mois, dernier paiement le 5 janvier.',
    )
    const paid = {
      kind: 'debt',
      amountCents: 2_000,
      billCents: 4_000,
      date: '2026-12-16',
      shares: [{ personId: 'hugo', name: 'Hugo', amountCents: 2_000 }],
    }
    expect(said(paid)).toBe(
      'Courses. Hugo a payé pour vous. vingt euros, aujourd’hui, sur quarante euros.',
    )
  })

  it('keeps every amount silent in « Mode discret »', () => {
    applyDiscreet(true)
    expect(
      spokenAnswer(
        reply({
          gauge: { usedCents: 5_000, totalCents: 20_000 },
          rows: [shop('Lidl', 1_000)],
        }),
      ),
    ).toBe('Courses. montant masqué dépensés en décembre. Lidl.')
  })
})
