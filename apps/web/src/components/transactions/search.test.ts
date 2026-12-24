import { describe, expect, it } from 'vitest'
import { parseTransactionsSearch } from './search'

const ACCOUNT = '10000000-0000-4000-8000-000000000001'
const CATEGORY = 'c0000000-0000-4000-8000-000000000001'

describe('transactions search params', () => {
  it('keeps valid params', () => {
    expect(
      parseTransactionsSearch({
        month: '2026-02',
        account: ACCOUNT,
        category: CATEGORY,
        kind: 'transfer',
        q: '  fakemart ',
        review: true,
        oneOff: true,
        sort: 'amount_asc',
      }),
    ).toEqual({
      month: '2026-02',
      account: ACCOUNT,
      category: CATEGORY,
      kind: 'transfer',
      q: 'fakemart',
      review: true,
      oneOff: true,
      sort: 'amount_asc',
    })
    expect(parseTransactionsSearch({ month: 'all', category: 'none' })).toEqual(
      { month: 'all', category: 'none' },
    )
  })

  it('drops invalid or meaningless params instead of failing', () => {
    expect(
      parseTransactionsSearch({
        month: '2026-13',
        account: 'nope',
        category: 'groceries',
        kind: 'refund',
        q: '   ',
        review: false,
        oneOff: 'yes',
        sort: 'random',
        page: 3,
      }),
    ).toEqual({})
  })

  it('reads a numeric search back as text', () => {
    // The router JSON-parses `?q=1234`.
    expect(parseTransactionsSearch({ q: 1234 })).toEqual({ q: '1234' })
  })
})
