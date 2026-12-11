import { describe, expect, it } from 'vitest'
import type { DocumentDto } from '#/api/types.gen'
import {
  monthPeriod,
  payslipDocumentOf,
  payslipDocumentTitle,
} from './payslip-vault'

const doc = (overrides: Partial<DocumentDto>): DocumentDto => ({
  id: 'd',
  kind: 'payslip',
  title: 'Fiche',
  accountId: null,
  importId: null,
  transactionId: null,
  recurringItemId: null,
  mediaType: 'application/pdf',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  sizeBytes: 1000,
  createdAt: '2026-12-01T08:00:00Z',
  ...overrides,
})

describe('payslip PDFs in the vault (#842)', () => {
  it('files a payslip under its whole month', () => {
    expect(monthPeriod('2026-02')).toEqual({
      periodStart: '2026-02-01',
      periodEnd: '2026-02-28',
    })
    expect(payslipDocumentTitle('2026-11')).toBe('Fiche de paie novembre 2026')
  })

  it('finds the month’s payslip PDF, the newest first, never another kind', () => {
    const documents = [
      doc({ id: 'old', createdAt: '2026-12-01T08:00:00Z' }),
      doc({ id: 'new', createdAt: '2026-12-05T08:00:00Z' }),
      doc({
        id: 'statement',
        kind: 'bank_statement',
        createdAt: '2026-12-06T08:00:00Z',
      }),
      doc({
        id: 'october',
        periodStart: '2026-10-01',
        periodEnd: '2026-10-31',
      }),
    ]
    expect(payslipDocumentOf(documents, '2026-11')?.id).toBe('new')
    expect(payslipDocumentOf(documents, '2026-09')).toBeUndefined()
  })
})
