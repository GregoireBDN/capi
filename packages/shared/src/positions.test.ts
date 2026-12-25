import { describe, expect, it } from 'vitest'
import { changePeriodText } from './crypto-account'
import {
  dividendErrors,
  fiveYearsOn,
  isValidIsin,
  lineErrors,
  linesSplit,
  linesStatus,
  normalizeIsin,
  statementWords,
  tickerOf,
  timeElapsed,
  timeLeftText,
} from './positions'

describe('PEA facts and the summary’s short texts (#413)', () => {
  it('counts what is left of the 5 years', () => {
    expect(fiveYearsOn('2022-03-12')).toBe('2027-03-12')
    expect(timeLeftText('2026-11-06', '2027-03-12')).toBe('Encore 4 mois')
    expect(timeLeftText('2025-11-06', '2027-03-12')).toBe(
      'Encore 1 an et 4 mois',
    )
    expect(timeLeftText('2027-03-01', '2027-03-12')).toBe('Encore 11 jours')
    expect(timeLeftText('2027-03-12', '2027-03-12')).toBe('Atteints')
    expect(timeElapsed('2022-03-12', '2027-03-12', '2024-09-11')).toBeCloseTo(
      0.5,
      2,
    )
  })

  it('says a change as short as it can', () => {
    expect(changePeriodText('2026-09-30', '2026-10-31', '2026')).toBe(
      'en un mois',
    )
    expect(changePeriodText('2026-11-05', '2026-11-06', '2026')).toBe(
      'depuis hier',
    )
    expect(changePeriodText('2026-06-30', '2026-09-30', '2026')).toMatch(
      /^depuis le 30 juin$/,
    )
  })
})

describe('ISIN', () => {
  it('checks the format and the check digit, like the API', () => {
    expect(isValidIsin('ZZ00MSCIWD03')).toBe(true)
    expect(isValidIsin('ZZ00MSCIWD04')).toBe(false)
    expect(isValidIsin('ZZ00MSCIWD0')).toBe(false)
    expect(isValidIsin(normalizeIsin(' zz00 msci-wd03'))).toBe(true)
  })
})

describe('dividendErrors (#414)', () => {
  const today = '2026-11-06'

  it('accepts a positive amount paid today or before', () => {
    expect(dividendErrors({ paidOn: today, amount: '12,34' }, today)).toEqual(
      {},
    )
  })

  it('refuses a future day, a missing date and a zero or invalid amount', () => {
    expect(
      dividendErrors({ paidOn: '2026-11-07', amount: '1' }, today),
    ).toEqual({ paidOn: 'La date ne peut pas être dans le futur' })
    expect(dividendErrors({ paidOn: '', amount: '0' }, today)).toEqual({
      paidOn: 'Indiquez une date',
      amount: 'Le montant doit être positif',
    })
    expect(dividendErrors({ paidOn: today, amount: 'abc' }, today)).toEqual({
      amount: 'Montant invalide (ex. 12,34)',
    })
  })
})

describe('lines of a PEA or a compte-titres (#413)', () => {
  const line = (isin: string, name: string, valueCents: number | null) => ({
    isin,
    name,
    ticker: null,
    valueCents,
    costCents: null,
    gainCents: null,
  })
  const data = {
    asOf: '2026-10-31',
    cashCents: 5_000,
    lines: [
      line('ZZ00MSCIWD03', 'ETF Monde (exemple)', 70_000),
      line('ZZ0000000002', 'ETF Sans Cours', null),
    ],
    totals: { pricedValueCents: 75_000, withoutPriceCount: 1 },
  }

  it('splits the value into its priced lines, the cash last', () => {
    expect(linesSplit(data)).toEqual([
      { key: 'ZZ00MSCIWD03', label: 'ETF Monde', cents: 70_000, index: 0 },
      { key: 'cash', label: 'Liquidités', cents: 5_000, index: null },
    ])
    expect(
      linesSplit({ ...data, totals: { ...data.totals, pricedValueCents: 0 } }),
    ).toEqual([])
  })

  it('says how many lines and what is missing', () => {
    expect(linesStatus(data)).toBe('2 lignes · 1 sans cours')
    expect(tickerOf(data.lines[0])).toBe('MOND')
    expect(tickerOf({ ticker: null, name: 'ETF Monde Durable' })).toBe('MD')
  })

  it('checks a typed line', () => {
    const typed = {
      isin: 'zz00 msci-wd03',
      name: '',
      quantity: '3,5',
      unitCost: '',
    }
    expect(lineErrors(typed, null)).toEqual({
      name: 'Indiquez le nom de la ligne',
    })
    expect(lineErrors(typed, 'ETF Monde')).toEqual({})
    expect(
      lineErrors({ ...typed, isin: 'ZZ00MSCIWD04', quantity: '0' }, 'x'),
    ).toEqual({
      isin: 'ISIN invalide : 12 caractères, dont la clé à la fin',
      quantity: 'Quantité invalide (ex. 12 ou 3,5)',
    })
  })

  it('names who wrote a statement, never an assistant when it is off', () => {
    expect(statementWords({ lineCount: 3, source: 'typed' }, true)).toBe(
      '3 lignes · saisi',
    )
    expect(statementWords({ lineCount: 1, source: 'mcp' }, true)).toBe(
      '1 ligne · lu par Claude',
    )
    expect(statementWords({ lineCount: 1, source: 'mcp' }, false)).toBe(
      '1 ligne · importé',
    )
  })
})
