import { describe, expect, it } from 'vitest'
import { closedMonthsWords, deletedWith, sameName } from './account-deletion'
import type { DeletionCounts } from './account-deletion'

const NONE: DeletionCounts = {
  transactions: 0,
  imports: 0,
  snapshots: 0,
  cryptoHoldings: 0,
  positionStatements: 0,
  dividends: 0,
  walletKeys: 0,
  recurringItems: 0,
  rules: 0,
}

describe('deletedWith', () => {
  it('lists only the kinds of data the account has, in order', () => {
    expect(
      deletedWith(
        { ...NONE, rules: 2, transactions: 140, snapshots: 3 },
        { type: 'checking' },
      ),
    ).toEqual([
      { kind: 'transactions', count: 140, label: 'Opérations' },
      { kind: 'snapshots', count: 3, label: 'Soldes enregistrés' },
      { kind: 'rules', count: 2, label: 'Règles' },
    ])
  })

  it('calls an investment’s snapshots its values', () => {
    expect(
      deletedWith({ ...NONE, snapshots: 5 }, { type: 'brokerage' })[0].label,
    ).toBe('Valeurs')
  })

  it('is empty for an account without data', () => {
    expect(deletedWith(NONE, { type: 'savings' })).toEqual([])
  })
})

describe('sameName', () => {
  it('matches whatever the case and spacing', () => {
    expect(sameName('  livret   a ', 'Livret A')).toBe(true)
    expect(sameName('Livret B', 'Livret A')).toBe(false)
    expect(sameName(' ', ' ')).toBe(false)
  })
})

describe('closedMonthsWords', () => {
  it('says the closed months keep their figures', () => {
    expect(closedMonthsWords(0)).toBeNull()
    expect(closedMonthsWords(1)).toBe('Le mois clôturé garde ses chiffres.')
    expect(closedMonthsWords(3)).toBe(
      'Les 3 mois clôturés gardent leurs chiffres.',
    )
  })
})
