import { describe, expect, it } from 'vitest'
import {
  isSearching,
  operationFilters,
  samePayment,
  typedSearch,
} from './receipt-operation'

describe('samePayment', () => {
  it('looks for the same amount around the day printed', () => {
    expect(samePayment({ amountCents: 42_800, day: '2026-10-14' })).toEqual({
      minAmountCents: 42_800,
      maxAmountCents: 42_800,
      from: '2026-09-13',
      to: '2026-12-15',
    })
  })

  it('without a day, at any date', () => {
    expect(samePayment({ amountCents: 990, day: null })).toEqual({
      minAmountCents: 990,
      maxAmountCents: 990,
    })
  })
})

describe('typedSearch', () => {
  it.each([
    ['', {}],
    ['  ', {}],
    [' boulang ', { q: 'boulang' }],
    ['Lot 42', { q: 'Lot 42' }],
    ['42', { minAmountCents: 4_200, maxAmountCents: 4_299 }],
    ['42,', { minAmountCents: 4_200, maxAmountCents: 4_299 }],
    ['42,5', { minAmountCents: 4_250, maxAmountCents: 4_259 }],
    ['8.39', { minAmountCents: 839, maxAmountCents: 839 }],
    ['−8,39 €', { minAmountCents: 839, maxAmountCents: 839 }],
    ['1 428', { minAmountCents: 142_800, maxAmountCents: 142_899 }],
  ])('reads « %s »', (text, filters) => {
    expect(typedSearch(text)).toEqual(filters)
  })
})

it('lists the expenses of every date until a month is chosen', () => {
  expect(operationFilters('', {})).toEqual({ kind: 'expense' })
  expect(
    operationFilters('café', { month: '2026-10', account: 'a' }),
  ).toMatchObject({
    q: 'café',
    month: '2026-10',
    accountId: 'a',
  })
  expect(isSearching(' ', { month: undefined })).toBe(false)
  expect(isSearching('', { month: '2026-10' })).toBe(true)
})
