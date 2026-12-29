import { describe, expect, it } from 'vitest'
import {
  appReturnUrl,
  connectedLabel,
  beforeDay,
  consentLeft,
  findBanks,
  readBank,
  readBanks,
  readUntil,
  readableBanks,
  suggestFeeds,
  withFeed,
} from './bank-connection'
import type {
  BankApi,
  BankConnection,
  ConnectedAccount,
  HeldAccount,
} from './bank-connection'

const opened = (
  id: string,
  changes: Partial<ConnectedAccount> = {},
): ConnectedAccount => ({
  id,
  kind: 'checking',
  currency: 'EUR',
  accountId: null,
  lastReadOn: null,
  ...changes,
})
const connection = (
  accounts: ConnectedAccount[],
  id = 'c1',
): BankConnection => ({
  id,
  bankName: 'CIC Est',
  state: 'active',
  validUntil: '2027-06-08T10:00:00.000Z',
  accounts,
})
const held = (id: string, changes: Partial<HeldAccount> = {}): HeldAccount => ({
  id,
  type: 'checking',
  institution: 'CIC',
  ...changes,
})

describe('beforeDay', () => {
  it('leaves the year out, even over New Year', () => {
    expect(beforeDay('2027-01-03')).toBe('Avant le 3\u00A0janv.')
  })
})

describe('consentLeft', () => {
  it('counts whole days in Paris', () => {
    // 23:30 UTC is already the next day in Paris.
    const left = consentLeft(
      { state: 'active', validUntil: '2026-12-29T23:30:00.000Z' },
      '2026-12-23',
    )
    expect(left).toMatchObject({ days: 7, until: '2026-12-30', soon: true })
  })

  it('is not soon at 8 days', () => {
    const at = (validUntil: string) =>
      consentLeft({ state: 'active', validUntil }, '2026-12-23')
    expect(at('2026-12-31T10:00:00Z')?.soon).toBe(false)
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

describe('readableBanks', () => {
  it('keeps the banks agreed to that feed an account', () => {
    const fed = connection([opened('1', { accountId: 'a' })], 'fed')
    const unfed = connection([opened('1')], 'unfed')
    const over = { ...fed, id: 'over', state: 'ended' as const }
    expect(
      readableBanks([fed, unfed, over], '2026-12-23').map(({ id }) => id),
    ).toEqual(['fed'])
  })
})

describe('withFeed', () => {
  it('takes the account from the bank account that fed it', () => {
    expect(withFeed({ '1': 'a', '2': null }, '2', 'a')).toEqual({
      '1': null,
      '2': 'a',
    })
  })

  it('leaves the others when none is chosen', () => {
    expect(withFeed({ '1': 'a', '2': null }, '1', null)).toEqual({
      '1': null,
      '2': null,
    })
  })
})

describe('appReturnUrl', () => {
  it('hands a consent asked from the app over to it', () => {
    expect(appReturnUrl({ state: 'app.s&1', code: 'c 2' })).toBe(
      'capi://import/bank?state=app.s%261&code=c%202',
    )
  })

  it('goes back without a code when the bank gave none', () => {
    expect(appReturnUrl({ state: 'app.abc', code: null })).toBe(
      'capi://import/bank?state=app.abc',
    )
  })

  it('keeps one asked from the web', () => {
    expect(appReturnUrl({ state: 'abc', code: 'c' })).toBeNull()
    expect(appReturnUrl({ state: null, code: 'c' })).toBeNull()
  })
})

describe('readBank', () => {
  class Refused extends Error {
    constructor(readonly status: number) {
      super('refused')
    }
  }
  const api = (
    answers: Record<string, { state: string; import?: string | null } | number>,
  ): BankApi<string> & { fed: string[] } => {
    const fed: string[] = []
    return {
      fed,
      setFeed: ({ connectedAccountId, accountId }) => {
        fed.push(`${connectedAccountId}=${accountId}`)
        return Promise.resolve()
      },
      readAccount: ({ connectedAccountId }) => {
        const answer = answers[connectedAccountId]
        return typeof answer === 'number'
          ? Promise.reject(new Refused(answer))
          : Promise.resolve(answer)
      },
      statusOf: (error) => (error instanceof Refused ? error.status : null),
    }
  }
  const two = connection([
    opened('1', { accountId: 'a' }),
    opened('2', { accountId: 'b', kind: 'savings' }),
    opened('3'),
  ])

  it('reads the accounts it feeds, and tells which had nothing', async () => {
    const read = await readBank(
      two,
      api({
        '1': { state: 'to_confirm', import: 'import-1' },
        '2': { state: 'up_to_date', import: null },
      }),
    )
    expect(read).toEqual({
      reads: ['import-1'],
      upToDate: ['b'],
      problem: null,
    })
  })

  it('saves a new bank’s feeds first, and reads those', async () => {
    const calls = api({ '3': { state: 'up_to_date' } })
    const read = await readBank(two, calls, { feeds: { '1': null, '3': 'c' } })
    expect(calls.fed).toEqual(['1=null', '3=c'])
    expect(read.upToDate).toEqual(['c'])
  })

  it('keeps what came before a failure', async () => {
    const read = await readBank(
      two,
      api({ '1': { state: 'to_confirm', import: 'import-1' }, '2': 503 }),
    )
    expect(read.reads).toEqual(['import-1'])
    expect(read.problem).toBe('La banque ne répond pas, réessayez plus tard')
  })

  it('says when the bank asks for the consent again', async () => {
    const read = await readBank(two, api({ '1': { state: 'consent_ended' } }))
    expect(read.problem).toBe('CIC Est redemande votre accord')
  })

  it('goes on to the next bank after one that fails', async () => {
    let done = 0
    const read = await readBanks(
      [
        connection([opened('1', { accountId: 'a' })], 'first'),
        connection([opened('2', { accountId: 'b' })], 'second'),
      ],
      api({ '1': 502, '2': { state: 'to_confirm', import: 'import-2' } }),
      () => done++,
    )
    expect(read.reads).toEqual(['import-2'])
    expect(read.problem).toBe('La banque a refusé, réessayez plus tard')
    expect(done).toBe(1)
  })
})
