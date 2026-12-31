import { describe, expect, it } from 'vitest'
import {
  activeFilterCount,
  chipFilterCount,
  isDefaultSearch,
  toFilters,
} from './transaction-search'

const ACCOUNT = '10000000-0000-4000-8000-000000000001'
const CATEGORY = 'c0000000-0000-4000-8000-000000000001'

describe('transactions search', () => {
  it('maps the search to API filters', () => {
    expect(toFilters({}, '2026-11')).toEqual({ month: '2026-11' })
    expect(toFilters({ month: 'all' }, '2026-11')).toEqual({})
    expect(
      toFilters(
        {
          month: '2026-02',
          account: ACCOUNT,
          category: 'none',
          kind: 'expense',
          q: 'cafe',
          review: true,
          oneOff: true,
          sort: 'date_asc',
        },
        '2026-11',
      ),
    ).toEqual({
      month: '2026-02',
      accountId: ACCOUNT,
      uncategorized: true,
      kind: 'expense',
      q: 'cafe',
      needsReview: true,
      isOneOff: true,
    })
    expect(toFilters({ category: CATEGORY }, '2026-11')).toEqual({
      month: '2026-11',
      categoryId: CATEGORY,
    })
  })

  it('asks for the refunds as such, never as a kind (#1834)', () => {
    expect(toFilters({ kind: 'refund', month: 'all' })).toEqual({
      refund: true,
    })
    expect(chipFilterCount({ kind: 'refund' })).toBe(1)
  })

  it('counts active filters', () => {
    expect(activeFilterCount({ month: '2026-01', sort: 'date_asc' })).toBe(0)
    expect(activeFilterCount({ q: 'x', review: true })).toBe(2)
    expect(isDefaultSearch({})).toBe(true)
    expect(isDefaultSearch({ sort: 'date_asc' })).toBe(false)
    expect(chipFilterCount({ q: 'x', review: true, oneOff: true })).toBe(1)
  })
})
