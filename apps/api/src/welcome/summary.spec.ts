import { describe, expect, it } from 'vitest'
import { biggestCategories, shownMonth, suggestedModules } from './summary'

const TODAY = '2026-12-06'

describe('shownMonth', () => {
  it('has no month without imported data', () => {
    expect(shownMonth([], null, TODAY)).toBeNull()
    // Rows typed by hand only: nothing was imported.
    expect(shownMonth(['2026-12'], null, TODAY)).toBeNull()
  })

  it('takes the last complete month over a later partial one', () => {
    expect(
      shownMonth(
        ['2026-09', '2026-10', '2026-11', '2026-12'],
        '2026-12-03',
        TODAY,
      ),
    ).toEqual({ month: '2026-11', status: 'complete', throughDay: null })
  })

  it('takes the month the data stops in when it reaches its last day', () => {
    expect(shownMonth(['2026-10', '2026-11'], '2026-11-30', TODAY)).toEqual({
      month: '2026-11',
      status: 'complete',
      throughDay: null,
    })
  })

  it('skips complete months without any operation', () => {
    expect(shownMonth(['2026-09', '2026-12'], '2026-12-03', TODAY)).toEqual({
      month: '2026-09',
      status: 'complete',
      throughDay: null,
    })
  })

  it('names a partial month as such when no complete one has operations', () => {
    expect(shownMonth(['2026-12'], '2026-12-03', TODAY)).toEqual({
      month: '2026-12',
      status: 'partial',
      throughDay: 3,
    })
  })

  it('has no month when the data stops in a month without operations', () => {
    expect(shownMonth([], '2026-12-03', TODAY)).toBeNull()
  })

  it('never shows a month after the data', () => {
    // A row dated ahead (a deferred debit) is no month to tell about.
    expect(shownMonth(['2026-11', '2027-01'], '2026-11-30', TODAY)).toEqual({
      month: '2026-11',
      status: 'complete',
      throughDay: null,
    })
  })
})

describe('biggestCategories', () => {
  const category = (key: string, spentCents: number) => ({ key, spentCents })

  it('keeps the three biggest and adds up the rest', () => {
    const { top, restCents } = biggestCategories(
      [
        category('d', 1_000),
        category('a', 50_000),
        category('c', 5_000),
        category('b', 20_000),
        category('e', 500),
      ],
      76_500,
    )
    expect(top.map((c) => c.key)).toEqual(['a', 'b', 'c'])
    expect(restCents).toBe(1_500)
  })

  it('never names a category that only got refunds', () => {
    const { top, restCents } = biggestCategories(
      [category('a', 4_000), category('refund', -1_000)],
      3_000,
    )
    expect(top.map((c) => c.key)).toEqual(['a'])
    expect(restCents).toBe(-1_000)
  })

  it('is empty for a month without expenses', () => {
    expect(biggestCategories([], 0)).toEqual({ top: [], restCents: 0 })
  })
})

describe('suggestedModules', () => {
  it('guesses nothing from nothing', () => {
    expect(suggestedModules({ recurringCount: 0, savedCents: 0 })).toEqual([])
  })

  it('ticks Abonnements with a recurring debit', () => {
    expect(suggestedModules({ recurringCount: 2, savedCents: 0 })).toEqual([
      'subscriptions',
    ])
  })

  it('ticks Enveloppes with money moved to savings, never when taken back', () => {
    expect(suggestedModules({ recurringCount: 0, savedCents: 30_000 })).toEqual(
      ['envelopes'],
    )
    expect(suggestedModules({ recurringCount: 0, savedCents: -5_000 })).toEqual(
      [],
    )
  })

  it('keeps the welcome’s order and never guesses the others', () => {
    expect(suggestedModules({ recurringCount: 1, savedCents: 1 })).toEqual([
      'subscriptions',
      'envelopes',
    ])
  })
})
