import { describe, expect, it } from 'vitest'
import type { AccountDto, DocumentDto } from '#/api/types.gen'
import {
  documentYears,
  formatSize,
  monthPeriod,
  yearSections,
} from './document-groups'

const doc = (over: Partial<DocumentDto>): DocumentDto => ({
  id: crypto.randomUUID(),
  kind: 'bank_statement',
  title: 'Relevé',
  accountId: 'a1',
  importId: null,
  transactionId: null,
  recurringItemId: null,
  mediaType: 'application/pdf',
  periodStart: null,
  periodEnd: null,
  sizeBytes: 1000,
  createdAt: '2026-11-03T10:00:00.000Z',
  ...over,
})

const account = (id: string, name: string, position: number) =>
  ({ id, name, position }) as AccountDto

describe('yearSections (#889)', () => {
  it('lists the year by account and kind, newest month first', () => {
    const docs = [
      doc({ accountId: 'a2', periodEnd: '2026-03-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-01-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-03-31' }),
      doc({
        kind: 'receipt',
        accountId: null,
        mediaType: 'image/jpeg',
        createdAt: '2026-04-02T10:00:00.000Z',
      }),
      doc({ kind: 'payslip', accountId: null, periodEnd: '2026-02-28' }),
      doc({ kind: 'other', accountId: null }),
      doc({ accountId: 'a1', periodEnd: '2025-12-31' }),
    ]
    const accounts = [account('a2', 'Livret', 1), account('a1', 'Courant', 0)]
    const sections = yearSections(docs, 2026, accounts)
    expect(sections.map((s) => [s.key, s.docs.length])).toEqual([
      ['bank_statement:a1', 2],
      ['bank_statement:a2', 1],
      ['payslip', 1],
      ['receipt', 1],
      ['other', 1],
    ])
    expect(sections[0].docs.map((d) => d.periodEnd)).toEqual([
      '2026-03-31',
      '2026-01-31',
    ])
    expect(yearSections(docs, 2025, accounts)).toHaveLength(1)
    expect(documentYears(docs)).toEqual([2026, 2025])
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
