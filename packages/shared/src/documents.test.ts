import { describe, expect, it } from 'vitest'
import {
  documentYears,
  formatSize,
  monthPeriod,
  yearSections,
  documentErrorMessage,
  documentPlace,
  fileTile,
  vaultLockedReason,
  vaultTimeLeft,
} from './documents'
import type { VaultDocument } from './documents'

const doc = (over: Partial<VaultDocument>): VaultDocument => ({
  kind: 'bank_statement',
  title: 'Relevé',
  accountId: 'a1',
  periodEnd: null,
  createdAt: '2026-11-03T10:00:00.000Z',
  ...over,
})

const account = (id: string, name: string, position: number) => ({
  id,
  name,
  position,
})

describe('yearSections (#889)', () => {
  it('lists the year by account and kind, newest month first', () => {
    const docs = [
      doc({ accountId: 'a2', periodEnd: '2026-03-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-01-31' }),
      doc({ accountId: 'a1', periodEnd: '2026-03-31' }),
      doc({
        kind: 'receipt',
        accountId: null,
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

describe('fileTile', () => {
  it('says the month, and the day of a receipt or a cancellation proof', () => {
    expect(fileTile(doc({ periodEnd: '2026-03-31' }))).toEqual({
      day: null,
      month: 2,
    })
    expect(
      fileTile(doc({ kind: 'receipt', createdAt: '2026-04-30T22:30:00.000Z' })),
    ).toEqual({ day: '1', month: 4 })
    expect(
      fileTile(doc({ kind: 'cancellation', periodEnd: '2026-06-09' })),
    ).toEqual({ day: '9', month: 5 })
  })
})

describe('the vault closing', () => {
  it('counts down to the minute and second', () => {
    const until = '2026-12-25T10:05:00.000Z'
    expect(
      vaultTimeLeft(until, Date.parse('2026-12-25T10:00:01.000Z')),
    ).toEqual({ seconds: 299, text: '4:59' })
    expect(vaultTimeLeft(until, Date.parse(until) + 5000).seconds).toBe(0)
  })

  it('tells a closed vault from a locked key', () => {
    const refused = (apiMessage: string) => ({ status: 423, apiMessage })
    expect(vaultLockedReason(refused('Vault locked'))).toBe('vault')
    expect(vaultLockedReason(refused('Data key locked'))).toBe('key')
    expect(vaultLockedReason(refused('No data key'))).toBe('no-key')
    expect(vaultLockedReason({ status: 403, apiMessage: null })).toBeNull()
    expect(documentErrorMessage(refused('Vault locked'))).toBe(
      'Le coffre s’est refermé.',
    )
    expect(documentErrorMessage({ status: 413, apiMessage: null })).toBe(
      'Ce fichier dépasse 10 Mo.',
    )
    expect(documentErrorMessage(null)).toBe('Action impossible. Réessayez.')
  })
})

describe('documentPlace', () => {
  it('keeps the account for a statement only, and the whole month', () => {
    expect(documentPlace('bank_statement', 'a1', '2026-02')).toEqual({
      accountId: 'a1',
      periodStart: '2026-02-01',
      periodEnd: '2026-02-28',
    })
    expect(documentPlace('payslip', 'a1', '')).toEqual({
      accountId: null,
      periodStart: null,
      periodEnd: null,
    })
  })
})
