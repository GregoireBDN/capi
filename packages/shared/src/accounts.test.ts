import { describe, expect, it } from 'vitest'
import {
  accountSubtitle,
  balanceDue,
  cryptoRow,
  formatSignedRate,
  investmentRows,
  isInvestmentType,
  listItem,
  nameSaysType,
  rowAside,
  valueDateText,
} from './accounts'
import type { AccountListItem } from './accounts'

const wallet = (over: Partial<AccountListItem>): AccountListItem => ({
  id: 'a',
  name: 'Wallet',
  type: 'crypto',
  institution: 'Plateforme',
  valueCents: 10000,
  valueDate: '2026-10-31',
  gainCents: 1000,
  returnRate: 0.1,
  stale: false,
  ...over,
})

describe('cryptoRow (#713)', () => {
  it('is nothing without a crypto account', () => {
    expect(cryptoRow([])).toBeNull()
  })

  it('names one account « Crypto », opening the Crypto page', () => {
    expect(cryptoRow([wallet({})])).toMatchObject({
      id: 'crypto',
      name: 'Crypto',
      institution: null,
      valueCents: 10000,
      returnRate: 0.1,
      link: 'crypto',
    })
  })

  it('adds several up, with the latest value date', () => {
    const row = cryptoRow([
      wallet({ id: 'a', valueDate: '2026-09-30' }),
      wallet({ id: 'b', valueCents: 2550, gainCents: -50, stale: true }),
    ])
    expect(row).toMatchObject({
      valueCents: 12550,
      valueDate: '2026-10-31',
      gainCents: 950,
      returnRate: null,
      stale: true,
      link: 'crypto',
    })
  })

  it('leaves the gain out when one is unknown', () => {
    const row = cryptoRow([wallet({}), wallet({ id: 'b', gainCents: null })])
    expect(row?.gainCents).toBeNull()
  })
})

const TODAY = '2026-11-20'

const livret = {
  id: 'l',
  name: 'Livret A',
  type: 'savings' as const,
  institution: 'Banque démo',
  balanceCents: 250000,
  balanceDate: '2026-10-31',
  balanceOnly: false,
}

describe('listItem', () => {
  it('reads a cash account from its balance', () => {
    expect(listItem(livret, undefined, TODAY)).toMatchObject({
      valueCents: 250000,
      valueDate: '2026-10-31',
      valueEstimated: false,
      gainCents: null,
      stale: false,
    })
  })

  it('reads an investment from its summary', () => {
    const row = listItem(
      { ...livret, type: 'brokerage', balanceCents: null },
      {
        valueCents: 500000,
        valueDate: '2026-09-30',
        valueEstimated: true,
        gainCents: 40000,
        returnRate: 0.087,
        stale: true,
      },
      TODAY,
    )
    expect(row).toMatchObject({
      valueCents: 500000,
      valueEstimated: true,
      gainCents: 40000,
      stale: true,
    })
  })

  it('asks for a « Solde seul » balance after a month (#775)', () => {
    const typed = { ...livret, balanceOnly: true }
    expect(listItem(typed, undefined, TODAY).stale).toBe(false)
    expect(listItem(typed, undefined, '2026-12-02').stale).toBe(true)
    expect(balanceDue({ balanceDate: null }, TODAY)).toBe(true)
  })
})

describe('investmentRows', () => {
  it('puts the crypto accounts last, as one row', () => {
    const rows = investmentRows([
      wallet({ id: 'a' }),
      wallet({ id: 'p', type: 'brokerage', name: 'PEA' }),
      wallet({ id: 'b' }),
    ])
    expect(rows.map((row) => row.id)).toEqual(['p', 'crypto'])
  })
})

describe('what a row says', () => {
  it('knows the investments from the cash accounts', () => {
    expect(isInvestmentType('gift_card')).toBe(false)
    expect(isInvestmentType('meal_voucher')).toBe(false)
    expect(isInvestmentType('securities')).toBe(true)
  })

  it('does not repeat a type the name says', () => {
    expect(nameSaysType('Livret A', 'savings')).toBe(true)
    expect(nameSaysType('Épargne salariale Démo', 'employee_savings')).toBe(
      true,
    )
    expect(nameSaysType('Compte perso', 'savings')).toBe(false)
  })

  it('writes the year of a value of another year only', () => {
    expect(valueDateText('2026-10-31', TODAY)).toBe('au 31 oct.')
    expect(valueDateText('2025-10-31', TODAY)).toBe('au 31 oct. 2025')
  })

  it('joins the type, the institution and the day', () => {
    const row = listItem(livret, undefined, TODAY)
    expect(accountSubtitle(row, [], TODAY)).toBe('Banque démo · au 31 oct.')
    expect(
      accountSubtitle(
        { ...row, name: 'Réserve', institution: null },
        [],
        TODAY,
      ),
    ).toBe('Livret d’épargne · au 31 oct.')
    expect(
      accountSubtitle(
        { ...row, name: 'Réserve', valueDate: null },
        ['savings'],
        TODAY,
      ),
    ).toBe('Banque démo · aucune valeur')
    expect(accountSubtitle({ ...row, valueEstimated: true }, [], TODAY)).toBe(
      'Banque démo · estimé au 31 oct.',
    )
  })

  it('signs a rate by hand, like Intl does', () => {
    const intl = new Intl.NumberFormat('fr-FR', {
      style: 'percent',
      maximumFractionDigits: 1,
      signDisplay: 'exceptZero',
    })
    for (const rate of [0.042, 0.1, 1.5, 0.0004, 0])
      expect(formatSignedRate(rate)).toBe(intl.format(rate))
    expect(formatSignedRate(-0.1)).toMatch(/^-10\s%$/)
    expect(formatSignedRate(-0.0004)).toMatch(/^0\s%$/)
  })

  it('shows the day of a value to update, else the rate, else the gain', () => {
    expect(rowAside(wallet({ stale: true }), TODAY)).toEqual({
      tone: 'stale',
      text: '31 oct.',
    })
    expect(rowAside(wallet({ stale: true, valueDate: null }), TODAY)).toEqual({
      tone: 'stale',
      text: 'à mettre à jour',
    })
    expect(rowAside(wallet({}), TODAY)).toEqual({
      tone: 'good',
      text: formatSignedRate(0.1),
    })
    expect(
      rowAside(wallet({ returnRate: null, gainCents: -1000 }), TODAY),
    ).toMatchObject({ tone: 'bad' })
    expect(rowAside(wallet({ gainCents: null }), TODAY)).toBeNull()
  })
})
