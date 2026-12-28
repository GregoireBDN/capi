import { describe, expect, it, vi } from 'vitest'
import {
  accountSource,
  balanceRefused,
  bankFeedsFor,
  changeWords,
  offeredSources,
  saveSource,
  sourceStep,
  sourceSummary,
  takesSource,
} from './account-source'
import type { BankConnection } from './bank-connection'

const TODAY = '2026-12-28'

const bank = (over: Partial<BankConnection> = {}): BankConnection => ({
  id: 'bank-1',
  bankName: 'Banque Démo',
  state: 'active',
  validUntil: '2027-03-01T12:00:00.000Z',
  accounts: [
    {
      id: 'opened-1',
      kind: 'checking',
      currency: 'EUR',
      accountId: 'account-1',
      lastReadOn: '2026-12-27',
    },
    {
      id: 'opened-2',
      kind: 'savings',
      currency: 'EUR',
      accountId: null,
      lastReadOn: null,
    },
  ],
  ...over,
})

const account = (over = {}) => ({
  id: 'account-1',
  type: 'checking',
  balanceOnly: false,
  institution: 'Banque Démo',
  ...over,
})

describe('accountSource', () => {
  it('names the bank that feeds the account', () => {
    const source = accountSource(account(), [bank()], TODAY)
    expect(source).toEqual({
      kind: 'bank',
      renew: false,
      feed: {
        connectionId: 'bank-1',
        connectedAccountId: 'opened-1',
        bankName: 'Banque Démo',
        label: 'Compte courant',
      },
    })
    expect(sourceSummary(source)).toBe('Banque Démo')
  })

  it('is a file for an account no bank feeds', () => {
    const source = accountSource(account({ id: 'account-2' }), [bank()], TODAY)
    expect(source).toEqual({ kind: 'file' })
    expect(sourceSummary(source)).toBe('Fichier')
  })

  it('is the balance alone, whatever the banks say', () => {
    const source = accountSource(
      account({ balanceOnly: true }),
      [bank()],
      TODAY,
    )
    expect(source).toEqual({ kind: 'balance' })
    expect(sourceSummary(source)).toBe('Solde seul')
  })

  it('keeps the bank once its consent is over, to renew', () => {
    // The API reads a consent past its last day as `ended`.
    const source = accountSource(account(), [bank({ state: 'ended' })], TODAY)
    expect(source.kind).toBe('bank')
    expect(source.renew).toBe(true)
    expect(sourceSummary(source)).toBe('Banque Démo · à renouveler')
  })

  it('counts nothing for a consent only asked for', () => {
    expect(
      accountSource(account(), [bank({ state: 'pending' })], TODAY).kind,
    ).toBe('file')
  })
})

describe('offeredSources', () => {
  it('never offers a bank without a provider', () => {
    expect(offeredSources({ kind: 'file' }, false)).toEqual(['file', 'balance'])
    expect(offeredSources({ kind: 'file' }, true)).toEqual([
      'bank',
      'file',
      'balance',
    ])
  })

  it('keeps the bank of an account one still feeds', () => {
    expect(offeredSources({ kind: 'bank' }, false)).toContain('bank')
  })
})

describe('bankFeedsFor', () => {
  it('lists the free accounts of a running consent, its own kind first', () => {
    const two = bank({
      accounts: [
        ...bank().accounts,
        {
          id: 'opened-3',
          kind: 'checking',
          currency: 'EUR',
          accountId: null,
          lastReadOn: null,
        },
        {
          id: 'opened-4',
          kind: 'card',
          currency: 'EUR',
          accountId: null,
          lastReadOn: null,
        },
        {
          id: 'opened-5',
          kind: 'checking',
          currency: 'USD',
          accountId: null,
          lastReadOn: null,
        },
      ],
    })
    const feeds = bankFeedsFor(account({ id: 'account-2' }), [two], TODAY)
    expect(feeds.map(({ connectedAccountId }) => connectedAccountId)).toEqual([
      'opened-3',
      'opened-2',
    ])
    expect(feeds[0].label).toBe('Compte courant 2')
  })

  it('offers nothing under a consent that is over', () => {
    expect(
      bankFeedsFor(
        account({ id: 'account-2' }),
        [bank({ state: 'ended' })],
        TODAY,
      ),
    ).toEqual([])
  })
})

describe('changing', () => {
  it('refuses the balance alone to an account with statements', () => {
    expect(balanceRefused({ kind: 'file' }, 2)).toBe(true)
    expect(balanceRefused({ kind: 'file' }, 0)).toBe(false)
    expect(balanceRefused({ kind: 'balance' }, 2)).toBe(false)
  })

  it('says what a change does', () => {
    expect(changeWords('file', 'file')).toBeNull()
    expect(changeWords('file', 'bank')).toBe('Lu depuis le dernier relevé')
    expect(changeWords('balance', 'bank')).toBe('Lu sur les 90 derniers jours')
    expect(changeWords('bank', 'file')).toBe('Tout est gardé')
    expect(changeWords('file', 'balance')).toBe('Le solde se tape à la main')
  })

  it('is for checking and savings accounts only', () => {
    expect(takesSource({ type: 'savings' })).toBe(true)
    expect(takesSource({ type: 'brokerage' })).toBe(false)
  })
})

describe('saveSource', () => {
  const api = () => ({
    setBalanceOnly: vi.fn().mockResolvedValue(undefined),
    setFeed: vi.fn().mockResolvedValue(undefined),
  })
  const linked = accountSource(account(), [bank()], TODAY)
  const free = bankFeedsFor(account({ id: 'account-2' }), [bank()], TODAY)[0]

  it('ends the feed to go back to files, and keeps the rest', async () => {
    const calls = api()
    await saveSource(
      { accountId: 'account-1', from: linked, to: 'file' },
      calls,
    )
    expect(calls.setFeed).toHaveBeenCalledWith({
      id: 'bank-1',
      connectedAccountId: 'opened-1',
      accountId: null,
    })
    expect(calls.setBalanceOnly).not.toHaveBeenCalled()
  })

  it('feeds a file account from the bank', async () => {
    const calls = api()
    await saveSource(
      {
        accountId: 'account-2',
        from: { kind: 'file' },
        to: 'bank',
        feed: free,
      },
      calls,
    )
    expect(calls.setFeed).toHaveBeenCalledWith({
      id: 'bank-1',
      connectedAccountId: 'opened-2',
      accountId: 'account-2',
    })
  })

  it('only flips the switch towards the balance alone', async () => {
    const calls = api()
    await saveSource(
      { accountId: 'account-1', from: linked, to: 'balance' },
      calls,
    )
    expect(calls.setBalanceOnly).toHaveBeenCalledWith('account-1', true)
    expect(calls.setFeed).not.toHaveBeenCalled()
  })

  it('takes imports again before a bank feeds a balance-only account', async () => {
    const calls = api()
    await saveSource(
      {
        accountId: 'account-2',
        from: { kind: 'balance' },
        to: 'bank',
        feed: free,
      },
      calls,
    )
    expect(calls.setBalanceOnly).toHaveBeenCalledWith('account-2', false)
    expect(calls.setFeed).toHaveBeenCalledTimes(1)
  })

  it('does nothing when nothing changes', async () => {
    const calls = api()
    await saveSource(
      { accountId: 'account-1', from: linked, to: 'bank' },
      calls,
    )
    expect(calls.setFeed).not.toHaveBeenCalled()
  })
})

describe('sourceStep', () => {
  it('says what the main key does', () => {
    const feeds = bankFeedsFor(account({ id: 'account-2' }), [bank()], TODAY)
    expect(sourceStep({ kind: 'file' }, 'file', feeds)).toBe('same')
    expect(sourceStep({ kind: 'file' }, 'bank', feeds)).toBe('save')
    expect(sourceStep({ kind: 'file' }, 'bank', [])).toBe('link')
    expect(sourceStep({ kind: 'bank', renew: true }, 'bank', [])).toBe('renew')
    expect(sourceStep({ kind: 'bank', renew: true }, 'file', [])).toBe('save')
  })
})
