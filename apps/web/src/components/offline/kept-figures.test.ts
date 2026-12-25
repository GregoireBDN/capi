import { describe, expect, it } from 'vitest'
import type {
  DashboardAccountDto,
  EnvelopeDto,
  TransactionDto,
} from '#/api/types.gen'
import { budgetOf, checkingOf, operationOf } from '@capi/shared/offline-figures'

/** What Capi keeps to open without a connection (#1295). Synthetic data. */

const transaction = (overrides: Partial<TransactionDto> = {}) =>
  ({
    id: 'operation',
    accountName: 'Compte secret',
    bookingDate: '2026-12-20',
    amountCents: -1250,
    rawLabel: 'PAIEMENT CB EPICERIE FICTIVE',
    merchant: 'Epicerie fictive',
    kind: 'expense',
    category: {
      id: 'category',
      slug: 'courses',
      name: 'Courses',
      color: '#aabbcc',
      icon: null,
      kind: 'expense',
    },
    note: 'note privée',
    splits: [],
    shares: [{ contactName: 'Contact fictif' }],
    ...overrides,
  }) as TransactionDto

describe('the figures kept to open offline', () => {
  it('keeps the checking accounts only', () => {
    const accounts = [
      { id: 'a', name: 'Courant', type: 'checking', balanceCents: 100 },
      { id: 'b', name: 'Livret', type: 'savings', balanceCents: 200 },
      { id: 'c', name: 'PEA', type: 'brokerage', balanceCents: 300 },
    ] as DashboardAccountDto[]
    expect(checkingOf(accounts)).toEqual([
      { id: 'a', name: 'Courant', balanceCents: 100 },
    ])
  })

  it('keeps an operation’s row, never its note, bank label or contacts', () => {
    const kept = operationOf(transaction())
    expect(kept).toEqual({
      id: 'operation',
      bookingDate: '2026-12-20',
      amountCents: -1250,
      kind: 'expense',
      label: 'Epicerie fictive',
      category: { name: 'Courses', color: '#aabbcc', icon: null },
      split: false,
    })
  })

  it('shows a split operation as split', () => {
    const splits = [{}, {}] as TransactionDto['splits']
    const kept = operationOf(transaction({ splits }))
    expect(kept.split).toBe(true)
    expect(kept.category).toBeNull()
  })

  it('keeps what a budget’s row shows', () => {
    const line = {
      categoryId: 'category',
      slug: 'courses',
      name: 'Courses',
      color: null,
      icon: null,
      targetCents: 40000,
      spentCents: 10000,
      remainingCents: 30000,
      paceCents: 20000,
      aheadOfPace: false,
      manualCents: 999,
    } as EnvelopeDto
    expect(budgetOf(line)).not.toHaveProperty('manualCents')
    expect(budgetOf(line).remainingCents).toBe(30000)
  })
})
