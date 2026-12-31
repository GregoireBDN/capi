import { describe, expect, it } from 'vitest'
import type { BankConnection } from './bank-connection'
import {
  afterSteps,
  banksDue,
  placementsDelta,
  readToday,
  statementStep,
  syncFace,
  syncWords,
  waitingReads,
  walletChanges,
  walletsDue,
} from './sync-all'
import type { SyncedImport } from './sync-all'

const TODAY = '2026-12-31'
const bank = (
  lastReadOn: string | null,
  more: Partial<BankConnection> = {},
): BankConnection => ({
  id: 'cic',
  bankName: 'CIC',
  state: 'active',
  validUntil: '2027-05-01T10:00:00Z',
  accounts: [
    {
      id: 'courant',
      kind: 'checking',
      currency: 'EUR',
      accountId: 'capi-courant',
      lastReadOn,
    },
    {
      id: 'livret',
      kind: 'savings',
      currency: 'EUR',
      accountId: null,
      lastReadOn: null,
    },
  ],
  ...more,
})
const read = (createdAt: string, more: Partial<SyncedImport> = {}) => ({
  id: createdAt,
  accountId: 'capi-courant',
  source: 'bank_connection',
  status: 'pending',
  createdAt,
  counts: { new: 3 },
  ...more,
})

describe('banksDue', () => {
  const due = (connection: BankConnection, imports: SyncedImport[] = []) =>
    banksDue([connection], imports, TODAY).flatMap(({ accounts }) =>
      accounts.map(({ id }) => id),
    )

  it('gives the accounts that feed Capi and are not read up to yesterday', () => {
    expect(due(bank(null))).toEqual(['courant'])
    expect(due(bank('2026-12-29'))).toEqual(['courant'])
    expect(due(bank('2026-12-30'))).toEqual([])
  })

  it('leaves an account whose statement read today waits', () => {
    // 23:30 UTC the day before is today in Paris.
    expect(due(bank('2026-12-29'), [read('2026-12-30T23:30:00Z')])).toEqual([])
  })

  it('reads again over a statement left waiting since another day', () => {
    expect(due(bank('2026-12-29'), [read('2026-12-30T10:00:00Z')])).toEqual([
      'courant',
    ])
  })

  it('leaves a consent that is over', () => {
    expect(due(bank(null, { state: 'ended' }))).toEqual([])
  })
})

describe('waitingReads', () => {
  it('keeps the banks’ statements to confirm, the oldest first', () => {
    const ids = waitingReads([
      read('2026-12-31T09:00:00Z'),
      read('2026-12-30T09:00:00Z'),
      read('2026-12-29T09:00:00Z', { status: 'committed' }),
      read('2026-12-28T09:00:00Z', { source: 'cic_csv' }),
    ]).map(({ id }) => id)
    expect(ids).toEqual(['2026-12-30T09:00:00Z', '2026-12-31T09:00:00Z'])
  })
})

describe('walletsDue', () => {
  const wallet = (cryptoSyncedAt: string | null) => ({
    cryptoSource: 'wallet',
    cryptoSyncedAt,
  })

  it('is so until every wallet was read today', () => {
    expect(walletsDue([wallet(null)], TODAY)).toBe(true)
    expect(walletsDue([wallet('2026-12-30T10:00:00Z')], TODAY)).toBe(true)
    expect(walletsDue([wallet('2026-12-31T04:00:00Z')], TODAY)).toBe(false)
  })

  it('leaves out an archived wallet and an exchange', () => {
    const accounts = [
      { ...wallet(null), archivedAt: '2026-01-01T00:00:00Z' },
      { cryptoSource: 'exchange', cryptoSyncedAt: null },
    ]
    expect(walletsDue(accounts, TODAY)).toBe(false)
  })
})

describe('readToday', () => {
  it('holds until midnight in Paris', () => {
    expect(readToday(0, TODAY)).toBe(false)
    expect(readToday(Date.parse('2026-12-30T22:59:00Z'), TODAY)).toBe(false)
    expect(readToday(Date.parse('2026-12-30T23:01:00Z'), TODAY)).toBe(true)
  })
})

describe('the key of the dashboard', () => {
  const face = (state: Partial<Parameters<typeof syncFace>[0]>) =>
    syncFace({
      reading: false,
      waiting: [],
      due: false,
      justRead: false,
      ...state,
    })
  const words = (state: Parameters<typeof face>[0]) => syncWords(face(state)!)

  it('is not there with nothing to say', () => {
    expect(face({})).toBeNull()
  })

  it('counts the new operations of every statement that waits', () => {
    const waiting = [read('a'), read('b', { counts: { new: 9 } })]
    expect(face({ waiting, due: true })).toEqual({
      kind: 'news',
      operations: 12,
    })
    expect(words({ waiting })).toBe('Nouvelles opérations')
    expect(words({ waiting: [read('a', { counts: { new: 1 } })] })).toBe(
      'Nouvelle opération',
    )
  })

  it('says a statement with questions only is to confirm', () => {
    expect(words({ waiting: [read('a', { counts: { new: 0 } })] })).toBe(
      'Relevé à valider',
    )
  })

  it('says what it does, then how it ended', () => {
    expect(words({ reading: true, due: true })).toBe('Lecture…')
    expect(words({ due: true, justRead: true })).toBe('Relire la banque')
    expect(words({ justRead: true })).toBe('À jour')
  })
})

describe('walletChanges', () => {
  const account = (
    accountId: string,
    valueCents: number,
    source = 'wallet',
  ) => ({
    accountId,
    name: accountId,
    source,
    valueCents,
  })

  it('says how far each wallet moved, the others left out', () => {
    expect(
      walletChanges(
        [account('ledger', 10_000), account('binance', 500, 'exchange')],
        [
          account('ledger', 12_500),
          account('binance', 900, 'exchange'),
          account('new', 300),
        ],
      ),
    ).toEqual([
      { name: 'ledger', valueCents: 12_500, deltaCents: 2_500 },
      { name: 'new', valueCents: 300, deltaCents: 0 },
    ])
  })
})

describe('the steps of a read of everything', () => {
  const placements = [
    { name: 'Ledger', valueCents: 100, deltaCents: 40 },
    { name: 'Trezor', valueCents: 100, deltaCents: -15 },
  ]

  it('leaves out a step with nothing to show', () => {
    expect(afterSteps({ unchanged: [], placements })).toEqual(['placements'])
    expect(afterSteps({ unchanged: ['Courant'], placements: [] })).toEqual([
      'unchanged',
    ])
  })

  it('counts a statement among all the steps', () => {
    const sync = { statements: 2, after: { unchanged: ['Livret'], placements } }
    expect(statementStep(sync, 1)).toEqual({ at: 1, total: 4 })
    expect(statementStep(sync, 0)).toEqual({ at: 2, total: 4 })
    expect(statementStep(null, 0)).toBeNull()
  })

  it('adds up what the placements moved by', () => {
    expect(placementsDelta(placements)).toBe(25)
  })
})
