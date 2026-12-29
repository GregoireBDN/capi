// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { searchEverything } from '@capi/shared/search-everything'
import { operationEntry } from './entries'
import type { TransactionDto } from '#/api/types.gen'

describe('operationEntry', () => {
  const transaction = {
    id: 't1',
    rawLabel: 'PRLV SALLE DE SPORT',
    merchant: 'Salle de sport',
    bookingDate: '2026-12-05',
    amountCents: -2990,
  } as TransactionDto

  it('names the operation and says its day and amount', () => {
    const entry = operationEntry(transaction)
    expect(entry.name).toBe('Salle de sport')
    expect(entry.detail).toContain('5 déc.')
    expect(entry.detail).toContain('29,90')
  })

  it('opens Opérations on its month, never moved by a time zone', () => {
    expect(operationEntry(transaction).target).toMatchObject({
      to: '/transactions',
      search: { month: '2026-12', q: 'Salle de sport' },
    })
    const firstDay = { ...transaction, bookingDate: '2026-01-01' }
    expect(operationEntry(firstDay).detail).toContain('1er janv.')
  })
})

describe('searchEverything on rows', () => {
  it('keeps what a row carries beside its name', () => {
    const rows = [
      { kind: 'person' as const, id: 'p', name: 'Sam', detail: 'x' },
    ]
    expect(searchEverything(rows, 'sa')[0]?.items[0]?.detail).toBe('x')
  })
})
