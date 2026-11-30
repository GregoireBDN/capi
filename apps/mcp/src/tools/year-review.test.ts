import { describe, expect, it } from 'vitest'
import type { YearMonthDto, YearReviewDto } from '../api/types.js'
import { connect } from '../test/mock-api.js'

/** Synthetic data only. */
function months(): YearMonthDto[] {
  return Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, '0')}`,
    status: i < 10 ? 'complete' : i === 10 ? 'partial' : 'empty',
    throughDay: i === 10 ? 28 : null,
    incomeCents: i < 11 ? 250000 : 0,
    expenseCents: i < 11 ? -200000 : 0,
    savedCents: i < 11 ? 50000 : 0,
  }))
}

const review: YearReviewDto = {
  period: {
    year: 2026,
    dataUntil: '2026-11-28',
    status: 'partial',
    until: '2026-11-28',
    previousYear: 2025,
    previousUntil: '2025-11-28',
    defaultYear: 2026,
  },
  years: [2025, 2026],
  totals: {
    incomeCents: 2750000,
    expenseCents: -2200000,
    savedCents: 550000,
    savingsRate: 0.2,
  },
  previous: {
    incomeCents: 2600000,
    expenseCents: -2150000,
    savedCents: 450000,
    savingsRate: 0.17,
  },
  months: months(),
  categories: [
    {
      categoryId: 'c-1',
      slug: 'loyer-fictif',
      name: 'Loyer fictif',
      color: null,
      icon: null,
      spentCents: 950000,
      previousSpentCents: 950000,
      deltaCents: 0,
    },
  ],
  otherCents: 1250000,
  biggestIncrease: {
    categoryId: 'c-2',
    slug: 'repas-fictifs',
    name: 'Repas fictifs',
    color: null,
    icon: null,
    spentCents: 218000,
    previousSpentCents: 154000,
    deltaCents: 64000,
  },
  netWorth: {
    startDate: '2025-12-31',
    startCents: 2480000,
    endDate: '2026-11-29',
    endCents: 3310000,
  },
  recurring: { yearlyCents: 114000, count: 6 },
  envelopes: { reachedCount: 2, withTargetCount: 3 },
}

describe('year_review', () => {
  it('summarizes the year, compared like for like', async () => {
    const { call, calls } = await connect({ '/api/year-review': review })
    const { text } = await call('year_review', { year: 2026 })
    expect(
      calls
        .find((c) => c.url.pathname === '/api/year-review')
        ?.url.searchParams.get('year'),
    ).toBe('2026')
    expect(text).toContain(
      "Bilan de 2026 : année partielle, données jusqu'au 28/11/2026.",
    )
    expect(text).toContain("taux d'épargne 20 %")
    expect(text).toContain("2025 jusqu'au 28/11/2025 :")
    expect(text).toContain("- novembre 2026 (jusqu'au 28) :")
    expect(text).not.toContain('décembre 2026')
    expect(text).toContain('- Loyer fictif : 9 500,00 €')
    expect(text).toContain('Plus forte hausse : Repas fictifs')
    expect(text).toContain('Enveloppes avec objectif atteintes : 2 sur 3.')
  })

  it('says when the year has no data', async () => {
    const { call } = await connect({
      '/api/year-review': {
        ...review,
        period: { ...review.period, status: 'empty', until: null },
      },
    })
    const { text } = await call('year_review')
    expect(text).toBe('Aucune opération en 2026.')
  })
})
