import { describe, expect, it } from 'vitest'
import {
  BANK_STALE_AFTER_DAYS,
  buildTodos,
  isBankDataStale,
  type TodoInput,
} from './todos'

/** Synthetic data only. */
const quiet: TodoInput = {
  today: '2026-11-21',
  dataUntil: '2026-11-19',
  hasBankAccount: true,
  consents: [],
  previous: {
    month: '2026-10',
    closed: true,
    missing: 0,
    nextMonthBudgeted: true,
  },
  reviewCount: 0,
  toConfirm: 0,
  repayments: [],
  renewals: [],
  suggestedSubscriptions: 0,
  foundDividends: 0,
  staleValues: 0,
  staleBalances: 0,
}

describe('isBankDataStale', () => {
  it('calls data stale past seven days, not on the seventh', () => {
    expect(BANK_STALE_AFTER_DAYS).toBe(7)
    expect(isBankDataStale('2026-11-14', '2026-11-21')).toBe(false)
    expect(isBankDataStale('2026-11-13', '2026-11-21')).toBe(true)
    expect(isBankDataStale(null, '2026-11-21')).toBe(false)
  })
})

describe('buildTodos', () => {
  it('asks for a bank consent before the import it would make needless', () => {
    const todos = buildTodos({
      ...quiet,
      dataUntil: '2026-11-11',
      consents: [
        {
          id: 'a',
          bankName: 'Banque fictive',
          endsOn: '2026-11-20',
          ended: true,
        },
      ],
    })
    expect(todos).toEqual([
      {
        kind: 'bank_consent',
        id: 'a',
        name: 'Banque fictive',
        endsOn: '2026-11-20',
        ended: true,
      },
      { kind: 'import', dataUntil: '2026-11-11', ageDays: 10 },
    ])
  })

  it('has nothing to do when everything is up to date', () => {
    expect(buildTodos(quiet)).toEqual([])
  })

  it('puts the import first, then what fills the month, and closes it last (#1868)', () => {
    const todos = buildTodos({
      ...quiet,
      dataUntil: '2026-11-11',
      previous: {
        month: '2026-10',
        closed: false,
        missing: 2,
        nextMonthBudgeted: false,
      },
      reviewCount: 7,
      toConfirm: 3,
      repayments: [
        { contactName: 'Camille', amountCents: 2_400 },
        { contactName: 'Sam', amountCents: 1_000 },
      ],
      renewals: [
        { id: 'b', name: 'Antivirus test', renewalDate: '2026-12-02' },
        { id: 'a', name: 'Serveur test', renewalDate: '2026-11-28' },
      ],
      suggestedSubscriptions: 5,
      foundDividends: 2,
      staleValues: 1,
    })
    expect(todos.map((todo) => todo.kind)).toEqual([
      'import',
      'review',
      'capture',
      'repayment',
      'renewal',
      'renewal',
      'subscriptions',
      'dividends',
      'values',
      'close',
    ])
    expect(todos[0]).toEqual({
      kind: 'import',
      dataUntil: '2026-11-11',
      ageDays: 10,
    })
    expect(todos.at(-1)).toEqual({
      kind: 'close',
      month: '2026-10',
      missing: 2,
    })
    expect(todos[2]).toEqual({ kind: 'capture', count: 3 })
    expect(todos[3]).toEqual({
      kind: 'repayment',
      count: 2,
      contactName: 'Camille',
      amountCents: 2_400,
    })
    // The nearest renewal first.
    expect(todos[4]).toMatchObject({ kind: 'renewal', id: 'a' })
  })

  it('asks for the « Solde seul » balances first, even without an import (#775)', () => {
    expect(
      buildTodos({
        ...quiet,
        dataUntil: '2026-11-01',
        staleBalances: 2,
      }).map((todo) => todo.kind),
    ).toEqual(['balances', 'import'])
    expect(
      buildTodos({
        ...quiet,
        dataUntil: null,
        hasBankAccount: false,
        staleBalances: 3,
      }),
    ).toEqual([{ kind: 'balances', count: 3 }])
  })

  it('asks for the budget only once last month is closed', () => {
    const open = buildTodos({
      ...quiet,
      previous: { ...quiet.previous!, closed: false, nextMonthBudgeted: false },
    })
    expect(open.map((todo) => todo.kind)).toEqual(['close'])
    const closed = buildTodos({
      ...quiet,
      previous: { ...quiet.previous!, nextMonthBudgeted: false },
    })
    expect(closed).toEqual([{ kind: 'budget', month: '2026-11' }])
  })

  it('asks for a first import, never without a bank account', () => {
    expect(buildTodos({ ...quiet, dataUntil: null })).toEqual([
      { kind: 'import', dataUntil: null, ageDays: null },
    ])
    expect(
      buildTodos({ ...quiet, dataUntil: '2026-09-01', hasBankAccount: false }),
    ).toEqual([])
  })

  it('skips the close without a previous month to close', () => {
    expect(buildTodos({ ...quiet, previous: null })).toEqual([])
  })
})
