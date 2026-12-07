import { describe, expect, it } from 'vitest'
import type { AccountDto, DocumentDto } from '#/api/types.gen'
import {
  documentYears,
  formatSize,
  groupDocuments,
  monthPeriod,
} from './document-groups'

const doc = (over: Partial<DocumentDto>): DocumentDto => ({
  id: crypto.randomUUID(),
  kind: 'bank_statement',
  title: 'Relevé',
  accountId: 'a1',
  importId: null,
  transactionId: null,
  mediaType: 'application/pdf',
  periodStart: null,
  periodEnd: null,
  sizeBytes: 1000,
  createdAt: '2026-11-03T10:00:00.000Z',
  ...over,
})

const account = (id: string, name: string, position: number) =>
  ({ id, name, position }) as AccountDto

describe('groupDocuments (#789)', () => {
  it('makes one card per account and one for the payslips, by month', () => {
    const docs = [
      doc({ accountId: 'a2', periodEnd: '2026-03-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-01-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-02-28' }),
      doc({ kind: 'payslip', accountId: null, periodEnd: '2026-02-28' }),
      doc({ kind: 'other', accountId: null }),
      doc({ accountId: 'a1', periodEnd: '2025-12-31' }),
    ]
    const accounts = [account('a2', 'Livret', 1), account('a1', 'Courant', 0)]
    const { groups, others } = groupDocuments(docs, 2026, accounts)
    expect(groups.map((g) => [g.name, g.count])).toEqual([
      ['Courant', 2],
      ['Livret', 1],
      ['Fiches de paie', 1],
    ])
    expect(groups[0].months.map((m) => m.length).slice(0, 3)).toEqual([1, 1, 0])
    expect(others).toHaveLength(1)
    expect(documentYears(docs)).toEqual([2026, 2025])
  })

  it('puts the receipts in their own card, last, by month filed (#889)', () => {
    const docs = [
      doc({
        kind: 'receipt',
        accountId: null,
        mediaType: 'image/jpeg',
        createdAt: '2026-04-02T10:00:00.000Z',
      }),
      doc({ kind: 'payslip', accountId: null, periodEnd: '2026-02-28' }),
      doc({ accountId: 'a1', periodEnd: '2026-01-31' }),
    ]
    const { groups } = groupDocuments(docs, 2026, [account('a1', 'Courant', 0)])
    expect(groups.map((g) => g.name)).toEqual([
      'Courant',
      'Fiches de paie',
      'Justificatifs',
    ])
    expect(groups[2].months[3]).toHaveLength(1)
  })

  it('formats sizes and month periods', () => {
    expect(formatSize(84 * 1024)).toBe('84 Ko')
    expect(formatSize(1024 * 1024 * 1024)).toBe('1 Go')
    expect(monthPeriod('2026-02')).toEqual({
      start: '2026-02-01',
      end: '2026-02-28',
    })
  })
})
