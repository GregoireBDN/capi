import { describe, expect, it } from 'vitest'
import { searchOfParams } from './search'

describe('the search an address asks for', () => {
  it('reads the web app’s params', () => {
    expect(searchOfParams({ review: 'true', month: 'all' })).toEqual({
      review: true,
      month: 'all',
    })
    expect(
      searchOfParams({
        month: '2026-02',
        kind: 'transfer',
        q: ' cafe ',
        oneOff: 'true',
        sort: 'amount_asc',
      }),
    ).toEqual({
      month: '2026-02',
      kind: 'transfer',
      q: 'cafe',
      oneOff: true,
      sort: 'amount_asc',
    })
  })

  it('drops what is not valid, and answers null for nothing', () => {
    expect(searchOfParams({})).toBeNull()
    expect(
      searchOfParams({
        month: '2026-13',
        kind: 'refund',
        review: 'false',
        sort: 'random',
        q: '  ',
        account: ['a', 'b'],
      }),
    ).toBeNull()
  })
})
