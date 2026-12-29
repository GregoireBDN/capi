import { describe, expect, it } from 'vitest'
import {
  chosenDay,
  dividendFacts,
  envelopeMoveFacts,
  investedFacts,
  lastBalanceFacts,
  lastPriceFacts,
  lastValueFacts,
  placedFacts,
  reserveFacts,
  yearFacts,
} from './panel-facts'
import type { PanelFact } from './panel-facts'

const TODAY = '2026-12-29'

/** « Le 30 nov. : 14 102 € », with plain spaces. */
const said = (facts: readonly PanelFact[]) =>
  facts.map(({ label, value, tone }) =>
    `${label} : ${value}${tone ? ` (${tone})` : ''}`.replace(/\s/g, ' '),
  )

describe('chosenDay', () => {
  it('names the day, its year when it is not this one', () => {
    expect(chosenDay(TODAY, TODAY)).toBe('Aujourd’hui')
    expect(chosenDay('2026-11-30', TODAY)).toBe('Lundi 30 nov.')
    expect(chosenDay('2025-06-01', TODAY)).toBe('Dimanche 1er juin 2025')
    expect(chosenDay('', TODAY)).toBe('Choisir un jour')
  })
})

describe('what a value, a price or the cash panel says', () => {
  it('gives what was known before', () => {
    const last = { valueCents: 1_410_240, valueDate: '2026-11-30' }
    expect(said(lastValueFacts(last, TODAY))).toEqual(['Le 30 nov. : 14 102 €'])
    expect(said(lastValueFacts({ ...last, valueDate: TODAY }, TODAY))).toEqual([
      'Aujourd’hui : 14 102 €',
    ])
    expect(
      lastValueFacts({ valueCents: null, valueDate: null }, TODAY),
    ).toEqual([])
    expect(
      said(
        lastPriceFacts({ priceEur: '487.1', priceDay: '2025-11-28' }, TODAY),
      ),
    ).toEqual(['Le 28 nov. 2025 : 487,10 €'])
    expect(lastPriceFacts({ priceEur: null, priceDay: null }, TODAY)).toEqual(
      [],
    )
  })

  it('always says something of a balance', () => {
    const balance = { balanceCents: 154_000, balanceDate: '2026-11-28' }
    expect(said(lastBalanceFacts(balance, TODAY))).toEqual([
      'Solde du 28 nov. : 1 540 €',
    ])
    expect(
      said(lastBalanceFacts({ ...balance, balanceDate: TODAY }, TODAY)),
    ).toEqual(['Déjà saisi aujourd’hui : 1 540 €'])
    expect(
      said(lastBalanceFacts({ balanceCents: null, balanceDate: null }, TODAY)),
    ).toEqual(['Dernier solde : Aucun'])
  })

  it('sums what is already placed', () => {
    expect(
      said(placedFacts([{ valueCents: 400_000 }, { valueCents: null }])),
    ).toEqual(['Déjà placé : 4 000 €'])
    expect(placedFacts([])).toEqual([])
  })
})

describe('dividendFacts', () => {
  const dividends = [
    { id: 'a', paidOn: '2026-03-02', amountCents: 50_00 },
    { id: 'b', paidOn: '2026-06-02', amountCents: 78_00 },
    { id: 'c', paidOn: '2025-06-02', amountCents: 10_00 },
  ]

  it('counts the one typed in its year, once', () => {
    const typed = { paidOn: '2026-12-23', cents: 42_10 }
    expect(said(dividendFacts(dividends, typed, TODAY))).toEqual([
      'Cette année : 170,10 €',
    ])
    expect(
      said(dividendFacts(dividends, { ...typed, id: 'b' }, TODAY)),
    ).toEqual(['Cette année : 92,10 €'])
    expect(
      said(
        dividendFacts(dividends, { paidOn: '2025-01-02', cents: null }, TODAY),
      ),
    ).toEqual(['En 2025 : 10,00 €'])
  })
})

describe('investedFacts', () => {
  const performance = {
    valueCents: 14_285_00,
    valueDate: '2026-11-30',
    contributionsCents: 13_500_00,
    linkedTransfersCount: 3,
  }
  const start = { amountCents: 12_000_00, on: '2026-01-02' }
  const facts = (
    cents: number | null,
    on: string,
    known: Partial<typeof performance> = {},
  ) =>
    said(
      investedFacts(
        'brokerage',
        { ...performance, ...known },
        { start, typed: { cents, on } },
      ),
    )

  it('says what is gained, what was paid in since included', () => {
    // 12 000 € on the 2nd of January and 1 500 € since: 785 € gained.
    expect(facts(12_000_00, start.on)).toEqual([
      'Valeur du PEA : 14 285 €',
      'Gagné : 785 € (good)',
    ])
    expect(facts(13_000_00, start.on)).toEqual([
      'Valeur du PEA : 14 285 €',
      'Perdu : 215 € (bad)',
    ])
  })

  it('counts nothing more on the day of the value itself', () => {
    expect(facts(14_000_00, '2026-11-30')[1]).toBe('Gagné : 285 € (good)')
  })

  it('never guesses: another day with transfers, or after the value', () => {
    const unknown = 'Gagné : —'
    expect(facts(13_000_00, '2026-06-30')[1]).toBe(unknown)
    expect(facts(13_000_00, '2026-12-15')[1]).toBe(unknown)
    expect(facts(null, start.on)[1]).toBe(unknown)
    // No transfer since the day it opened on: any later day counts the same.
    const quiet = { linkedTransfersCount: 0 }
    expect(facts(13_000_00, '2026-06-30', quiet)[1]).toBe(
      'Gagné : 1 285 € (good)',
    )
    expect(facts(13_000_00, '2025-12-31', quiet)[1]).toBe(unknown)
  })

  it('names another account than a PEA, and has nothing to say without a value', () => {
    const typed = { cents: 1, on: start.on }
    expect(
      investedFacts('life_insurance', performance, { start, typed })[0].label,
    ).toBe('Valeur du compte')
    expect(
      investedFacts(
        'brokerage',
        { ...performance, valueCents: null, valueDate: null },
        { start, typed },
      ),
    ).toEqual([])
  })
})

describe('the envelopes’ panels (#1632)', () => {
  it('says how far a reserve is from its target, when it has one', () => {
    const reserve = { totalCents: 1_080_00, targetCents: 1_800_00 }
    expect(said(reserveFacts(reserve))).toEqual([
      'De côté : 1 080 €',
      'Objectif : 1 800 €',
    ])
    expect(said(reserveFacts({ ...reserve, targetCents: null }))).toEqual([
      'De côté : 1 080 €',
    ])
  })

  it('says what the envelope holds, then after the gesture', () => {
    const held = { cents: 1_093_00 }
    expect(said(envelopeMoveFacts('add', held, 100_00))).toEqual([
      'Déjà de côté : 1 093 €',
      'Après l’ajout : 1 193 €',
    ])
    expect(said(envelopeMoveFacts('withdraw', held, 200_50))).toEqual([
      'De côté : 1 093 €',
      'Après le retrait : 892,50 €',
    ])
    expect(said(envelopeMoveFacts('move', held, 2_000_00))).toEqual([
      'De côté : 1 093 €',
      'Après le déplacement : 0 €',
    ])
  })

  it('says nothing after while no amount is typed, and names the free money', () => {
    const free = { cents: 6_913_63, free: true }
    expect(said(envelopeMoveFacts('move', free, null))).toEqual([
      'Disponibles : 6 913,63 €',
      'Après le déplacement : —',
    ])
  })

  it('says the year, and the months after a catch-up', () => {
    const year = { totalCents: 816_00 }
    expect(
      said(yearFacts(year, { monthlyCents: 68_00, nowCents: 68_00 })),
    ).toEqual(['À payer dans l’année : 816 €'])
    expect(
      said(yearFacts(year, { monthlyCents: 68_00, nowCents: 200_00 })),
    ).toEqual(['À payer dans l’année : 816 €', 'Les mois suivants : 68 €'])
  })
})
