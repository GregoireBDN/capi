import { describe, expect, it } from 'vitest'
import { titleCard } from './title-card'
import type { HeldTitle } from './title-card'
import { titleCodes } from './titles'

/** Synthetic data only. */
const LINE: HeldTitle = {
  isin: 'ZZ0000000016',
  name: 'ETF Monde (test)',
  ticker: 'MON',
  kind: 'etf',
  quantity: '20',
  unitCostEur: '400',
  costCents: 800_000,
  priceEur: '500',
  priceDay: '2026-09-30',
  valueCents: 1_000_000,
  gainCents: 200_000,
}
const PEA = { totalCents: 1_250_000, where: 'brokerage' } as const
const TODAY = '2026-11-06'
/** Thin and no-break spaces as plain ones. */
const plain = (text: string | undefined) => text?.replace(/\s/g, ' ')

describe('titleCard (#1956)', () => {
  it('says what it is, what it is worth, how many and what was paid', () => {
    const card = titleCard(LINE, PEA, TODAY)
    expect(card.name).toBe('ETF Monde')
    expect(plain(card.code)).toBe('MON · ETF · 80 % du PEA')
    expect(card.worthCents).toBe(1_000_000)
    expect(plain(card.gain?.text)).toBe('+2 000,00 € · +25 %')
    expect(card.facts.map((fact) => [fact.label, plain(fact.value)])).toEqual([
      ['Quantité', '20'],
      ['Payé par titre', '400,00 €'],
      ['Payé en tout', '8 000,00 €'],
    ])
    expect(plain(card.price?.value)).toBe('500,00 €')
    expect(card.price?.day).toBe('Au 30 sept.')
  })

  it('leaves out what is not known, without a dash', () => {
    const card = titleCard(
      {
        ...LINE,
        unitCostEur: null,
        costCents: null,
        gainCents: null,
        priceEur: null,
        priceDay: null,
        valueCents: null,
      },
      PEA,
      TODAY,
    )
    expect(card.code).toBe('MON · ETF')
    expect(card.worthCents).toBeNull()
    expect(card.gain).toBeNull()
    expect(card.price).toBeNull()
    expect(card.facts.map((fact) => fact.label)).toEqual(['Quantité'])
  })

  it('says no share for the only title, today for a price of the day', () => {
    const card = titleCard(
      { ...LINE, priceDay: TODAY },
      { ...PEA, totalCents: LINE.valueCents! },
      TODAY,
    )
    expect(card.code).toBe('MON · ETF')
    expect(card.price?.day).toBe('Aujourd’hui')
  })

  it('names the ISIN once where a title is corrected', () => {
    expect(titleCodes(LINE)).toBe('MON · ETF · ZZ0000000016')
    expect(titleCodes({ ...LINE, ticker: null, kind: null })).toBe(
      'ZZ0000000016',
    )
  })
})
