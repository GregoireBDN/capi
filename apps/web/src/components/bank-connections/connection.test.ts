import { describe, expect, it } from 'vitest'
import type { AccountDto, BankConnectionDto } from '#/api'
import {
  connectedLabel,
  consentLeft,
  findBanks,
  readUntil,
  suggestFeeds,
} from './connection'

const opened = (
  id: string,
  changes: Partial<BankConnectionDto['accounts'][number]> = {},
): BankConnectionDto['accounts'][number] => ({
  id,
  kind: 'checking',
  currency: 'EUR',
  accountId: null,
  lastReadOn: null,
  ...changes,
})
const connection = (
  accounts: BankConnectionDto['accounts'],
): BankConnectionDto => ({
  id: 'c1',
  provider: 'demo',
  bankName: 'CIC Est',
  bankCountry: 'FR',
  state: 'active',
  validUntil: '2027-06-08T10:00:00.000Z',
  accounts,
})
const held = (id: string, changes: Partial<AccountDto> = {}) =>
  ({ id, type: 'checking', institution: 'CIC', ...changes }) as AccountDto

describe('consentLeft', () => {
  it('counts whole days in Paris', () => {
    // 23:30 UTC is already the next day in Paris.
    const left = consentLeft(
      { state: 'active', validUntil: '2026-12-29T23:30:00.000Z' },
      '2026-12-23',
    )
    expect(left).toMatchObject({ days: 7, until: '2026-12-30', soon: true })
  })

  it('is not soon at 8 days, never over a full ring', () => {
    const at = (validUntil: string) =>
      consentLeft({ state: 'active', validUntil }, '2026-12-23')
    expect(at('2026-12-31T10:00:00Z')?.soon).toBe(false)
    expect(at('2027-12-23T10:00:00Z')?.share).toBe(1)
  })

  it('is nothing once ended', () => {
    expect(
      consentLeft(
        { state: 'ended', validUntil: '2027-01-01T10:00:00Z' },
        '2026-12-23',
      ),
    ).toBeNull()
  })
})

describe('readUntil', () => {
  it('is the oldest day of the accounts it feeds', () => {
    expect(
      readUntil(
        connection([
          opened('1', { accountId: 'a', lastReadOn: '2026-12-22' }),
          opened('2', { accountId: 'b', lastReadOn: '2026-12-20' }),
          opened('3'),
        ]),
      ),
    ).toBe('2026-12-20')
  })

  it('is nothing while an account was never read', () => {
    expect(
      readUntil(
        connection([
          opened('1', { accountId: 'a', lastReadOn: '2026-12-22' }),
          opened('2', { accountId: 'b' }),
        ]),
      ),
    ).toBeNull()
  })
})

describe('suggestFeeds', () => {
  it('names the only account of the kind at that bank', () => {
    expect(
      suggestFeeds(
        connection([opened('1'), opened('2', { kind: 'savings' })]),
        [
          held('a'),
          held('b', { institution: 'BoursoBank' }),
          held('c', { type: 'savings', institution: 'BoursoBank' }),
        ],
      ),
    ).toEqual({ '1': 'a', '2': null })
  })

  it('never guesses between two, on either side, nor in dollars', () => {
    const two = connection([opened('1'), opened('2')])
    expect(suggestFeeds(two, [held('a')])).toEqual({ '1': null, '2': null })
    const one = connection([opened('1')])
    expect(suggestFeeds(one, [held('a'), held('b')])).toEqual({ '1': null })
    const dollars = connection([opened('1', { currency: 'USD' })])
    expect(suggestFeeds(dollars, [held('a')])).toEqual({ '1': null })
  })
})

describe('connectedLabel', () => {
  it('numbers accounts the bank does not tell apart', () => {
    const all = [opened('1'), opened('2'), opened('3', { kind: 'savings' })]
    expect(all.map((account) => connectedLabel(account, all))).toEqual([
      'Compte courant 1',
      'Compte courant 2',
      'Livret',
    ])
  })
})

describe('findBanks', () => {
  const banks = ['Crédit Agricole', 'BNP Paribas', 'CIC'].map((name) => ({
    provider: 'demo',
    name,
    country: 'FR',
    maxConsentDays: 180,
  }))
  const names = (query: string) =>
    findBanks(banks, [held('a')], query).map(({ name }) => name)

  it('puts the user’s own bank first', () => {
    expect(names('')).toEqual(['CIC', 'BNP Paribas', 'Crédit Agricole'])
  })

  it('finds without accents', () => {
    expect(names('credit a')).toEqual(['Crédit Agricole'])
  })
})
