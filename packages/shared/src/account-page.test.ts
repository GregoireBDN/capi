import { describe, expect, it } from 'vitest'
import {
  changeSincePrevious,
  balancePoints,
  formatAge,
  giftCardEndsSoon,
  importsNeedCare,
  importsSummary,
  missingStatement,
  monthEndPoints,
  quietMonth,
  recurringDebitsSummary,
  upToLabel,
} from './account-page'
import type { BalanceHistory } from './account-page'

/** Synthetic data only. */
const history = (over: Partial<BalanceHistory> = {}): BalanceHistory => ({
  to: '2026-12-08',
  points: [
    { date: '2026-09-29', balanceCents: 90_000 },
    { date: '2026-09-30', balanceCents: 100_000 },
    { date: '2026-10-31', balanceCents: 120_000 },
    { date: '2026-11-30', balanceCents: 110_000 },
    { date: '2026-12-08', balanceCents: 130_000 },
  ],
  gaps: [],
  dataUntil: '2026-12-08',
  lastImportOn: '2026-12-09',
  ...over,
})

describe('the balance curve', () => {
  it('keeps each month end, then the last known day', () => {
    expect(monthEndPoints(history(), '2026')).toEqual([
      { cents: 100_000, label: 'Fin sept. 2026', month: '2026-09' },
      { cents: 120_000, label: 'Fin oct. 2026', month: '2026-10' },
      { cents: 110_000, label: 'Fin nov. 2026', month: '2026-11' },
      { cents: 130_000, label: 'Au 8 déc.', month: '2026-12' },
    ])
  })

  it('draws nothing under three points', () => {
    const short = history({ points: history().points.slice(-2) })
    expect(monthEndPoints(short, '2026')).toEqual([])
    expect(monthEndPoints(undefined, '2026')).toEqual([])
  })

  it('ends on the day the bank data goes to', () => {
    const account = { balanceDate: '2026-12-10' }
    expect(upToLabel(account, history(), '2026')).toBe('Au 10 déc.')
    expect(upToLabel({ balanceDate: null }, undefined, '2026')).toBeNull()
    expect(balancePoints(account, history(), '2026').at(-1)).toEqual({
      cents: 130_000,
      label: 'Au 10 déc.',
      month: '2026-12',
    })
  })
})

describe('whether it is up to date', () => {
  it('says how old something is', () => {
    expect(formatAge(0)).toBe('aujourd’hui')
    expect(formatAge(1)).toBe('hier')
    expect(formatAge(92)).toBe('il y a 92 jours')
  })

  it('says nothing while the data reaches the previous month end', () => {
    expect(missingStatement(history(), '2026-12-20')).toBeNull()
  })

  it('says where the data stops once a statement is missing (#1902)', () => {
    expect(
      missingStatement(history({ dataUntil: '2026-10-12' }), '2026-12-20'),
    ).toBe('les opérations s’arrêtent au 12 oct.')
    expect(missingStatement(history({ dataUntil: null }), '2026-12-20')).toBe(
      'aucun relevé importé',
    )
  })

  it('names a month without any operation (#1903)', () => {
    expect(quietMonth('2026-12')).toBe('Décembre au calme')
    expect(quietMonth('2026-08')).toBe('Août au calme')
  })
})

describe('« Plus d’informations »', () => {
  const done = { status: 'confirmed' }

  it('says the most pressing thing about the statements', () => {
    const today = '2026-12-20'
    expect(
      importsSummary(history(), today, [done, { status: 'pending' }]),
    ).toBe('1 import à valider')
    expect(importsSummary(history({ gaps: [{}, {}] }), today, [done])).toBe(
      '2 écarts de solde',
    )
    expect(importsSummary(history(), today, [])).toBe('aucun')
    expect(importsSummary(history(), today, [done])).toBe('à jour au 8 déc.')
    expect(importsSummary(history({ to: null }), today, [done, done])).toBe(
      '2 imports',
    )
  })

  it('is in amber while an import waits or a gap shows', () => {
    expect(importsNeedCare(history(), [done])).toBe(false)
    expect(importsNeedCare(history(), [{ status: 'pending' }])).toBe(true)
    expect(importsNeedCare(history({ gaps: [{}] }), [])).toBe(true)
  })

  it('counts the confirmed debits of the account, the active ones’ cost', () => {
    const item = {
      accountId: 'a',
      status: 'confirmed',
      direction: 'debit',
      ended: false,
      active: true,
      ownYearlyCostCents: 12_000,
    }
    const summary = recurringDebitsSummary(
      [
        item,
        { ...item, active: false, ownYearlyCostCents: 60_000 },
        { ...item, ended: true },
        { ...item, status: 'suggested' },
        { ...item, direction: 'credit' },
        { ...item, accountId: 'b' },
      ],
      'a',
    )
    expect(summary).toMatch(/^2 · 10,00\s€ \/ mois$/)
    expect(recurringDebitsSummary([item], 'c')).toBeNull()
  })
})

describe('a gift card', () => {
  it('turns amber in its last 30 days (#941)', () => {
    expect(giftCardEndsSoon('2027-01-19', '2026-12-20')).toBe(true)
    expect(giftCardEndsSoon('2027-01-20', '2026-12-20')).toBe(false)
  })
})

describe('changeSincePrevious', () => {
  it('is the last typed balance less the one before, and its day', () => {
    expect(
      changeSincePrevious([
        { date: '2026-09-30', valueCents: 100_00 },
        { date: '2026-10-31', valueCents: 250_00 },
        { date: '2026-11-30', valueCents: 220_00 },
      ]),
    ).toEqual({ cents: -30_00, since: '2026-10-31' })
  })

  it('is null with fewer than two balances', () => {
    expect(changeSincePrevious([])).toBeNull()
    expect(
      changeSincePrevious([{ date: '2026-10-31', valueCents: 1 }]),
    ).toBeNull()
  })
})
