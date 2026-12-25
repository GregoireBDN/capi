import { describe, expect, it } from 'vitest'
import {
  increaseNote,
  savedMonth,
  savedRingTotal,
  yearCompared,
  yearGap,
} from './year-review'

const period = {
  status: 'partial' as const,
  until: '2026-11-28',
  previousYear: 2025,
  previousUntil: '2025-11-28',
}

describe('the year in words', () => {
  it('draws money in and out as two positive bars', () => {
    expect(yearGap({ incomeCents: 500_000, expenseCents: -420_000 })).toEqual({
      incomeCents: 500_000,
      expenseCents: 420_000,
    })
    expect(yearGap({ incomeCents: -5, expenseCents: 10 })).toEqual({
      incomeCents: 0,
      expenseCents: 0,
    })
  })

  it('says how far the data goes and compares what was kept', () => {
    expect(
      yearCompared({
        period,
        totals: { savedCents: 320_000 },
        previous: { savedCents: 200_000 },
      }),
    ).toBe('Données jusqu’au 28 nov. · +1\u202f200\u00a0€ vs 2025')
    expect(
      yearCompared({
        period: { ...period, status: 'complete' },
        totals: { savedCents: 1 },
        previous: { savedCents: 1 },
      }),
    ).toBe('Année complète · autant qu’en 2025')
    expect(
      yearCompared({ period, totals: { savedCents: 1 }, previous: null }),
    ).toBe('Données jusqu’au 28 nov.')
  })

  it('reads a month of the rings', () => {
    expect(
      savedMonth({
        month: '2026-03',
        status: 'empty',
        throughDay: null,
        savedCents: 0,
      }),
    ).toEqual({ label: 'mars : pas encore de données', empty: true })
    expect(
      savedMonth({
        month: '2026-11',
        status: 'partial',
        throughDay: 28,
        savedCents: -12_000,
      }),
    ).toMatchObject({
      label: 'novembre, jusqu’au 28 : dépensé en plus 120\u00a0€',
      amount: '−120\u00a0€',
      current: true,
      value: 12_000,
      overspent: true,
    })
  })

  it('fills a ring against the month that moved the most', () => {
    const month = {
      month: '2026-01',
      status: 'complete' as const,
      throughDay: null,
    }
    expect(
      savedRingTotal([
        { ...month, savedCents: 5_000 },
        { ...month, savedCents: -9_000 },
      ]),
    ).toBe(9_000)
    expect(savedRingTotal([])).toBe(1)
  })

  it('compares the growing category on the same days', () => {
    expect(increaseNote({ previousSpentCents: 32_000 }, period)).toBe(
      '320\u00a0€ en 2025, au 28 nov.',
    )
    expect(
      increaseNote(
        { previousSpentCents: 32_000 },
        { ...period, status: 'complete' },
      ),
    ).toBe('320\u00a0€ en 2025')
  })
})
