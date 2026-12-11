import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { SpendingByCategoryDto } from '#/api/types.gen'
import { MonthFlow } from './MonthFlow'
import type { MonthParts } from './MonthFlow'

function part(
  kind: SpendingByCategoryDto['kind'],
  overrides: Partial<SpendingByCategoryDto>,
): SpendingByCategoryDto {
  return {
    kind,
    month: '2026-12',
    previousMonth: '2026-11',
    period: {
      month: '2026-12',
      dataUntil: '2026-12-01',
      status: 'partial',
      throughDay: 1,
      previousMonth: '2026-11',
      previousUntil: '2026-11-01',
      defaultMonth: '2026-12',
    },
    includeOneOffs: true,
    averageMonths: 6,
    averageFrom: '2026-06',
    totalCents: 0,
    transactionCount: 0,
    previousTotalCents: 0,
    averageTotalCents: 0,
    oneOffCents: 0,
    expectedCents: 0,
    categories: [],
    ...overrides,
  }
}

function renderFlow(parts: MonthParts) {
  render(<MonthFlow parts={parts} selected="expense" onSelect={() => {}} />)
}

describe('MonthFlow, calm figures (#959)', () => {
  it('waits for the income instead of showing a loss', () => {
    renderFlow({
      income: part('income', { expectedCents: 298_500 }),
      expense: part('expense', { totalCents: 47_500 }),
      savings: part('savings', {}),
    })
    expect(screen.getByText('En attendant les revenus')).toBeInTheDocument()
    expect(screen.queryByText(/Pris sur le compte/)).not.toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="month-flow-kept"]'),
    ).toHaveTextContent(/−475\s€/)
    // The expected income is drawn on the bar, and its amount said once.
    expect(
      document.querySelector('[data-slot="month-flow-expected"]'),
    ).toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="month-flow-expected-amount"]'),
    ).toHaveTextContent(/\+2\s985\s€ attendus/)
    expect(
      screen.getByRole('img', { name: /attendu 2\s985\s€/ }),
    ).toBeInTheDocument()
  })

  it('says what was taken once no income is expected any more', () => {
    renderFlow({
      income: part('income', { totalCents: 100_000 }),
      expense: part('expense', { totalCents: 147_500 }),
      savings: part('savings', {}),
    })
    expect(
      screen.getByText('Pris sur le compte courant à ce jour'),
    ).toBeInTheDocument()
    expect(
      document.querySelector('[data-slot="month-flow-expected"]'),
    ).not.toBeInTheDocument()
  })

  it('ignores expected income in a complete month', () => {
    const complete = {
      month: '2026-11',
      dataUntil: '2026-12-01',
      status: 'complete' as const,
      throughDay: null,
      previousMonth: '2026-10',
      previousUntil: '2026-10-31',
      defaultMonth: '2026-12',
    }
    renderFlow({
      income: part('income', { period: complete, expectedCents: 10_000 }),
      expense: part('expense', { period: complete, totalCents: 20_000 }),
      savings: part('savings', { period: complete }),
    })
    expect(screen.getByText('Pris sur le compte courant')).toBeInTheDocument()
  })
})
