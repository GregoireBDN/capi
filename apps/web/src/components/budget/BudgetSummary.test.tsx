import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { BudgetLineDto, BudgetMonthDto } from '#/api/types.gen'
import { BudgetSummary } from './BudgetSummary'

/** Synthetic figures only. */
const GROCERIES = '00000000-0000-4000-8000-0000000000a1'
const LEISURE = '00000000-0000-4000-8000-0000000000a2'

function line(
  categoryId: string,
  targetCents: number,
  spentCents: number,
  status: BudgetLineDto['status'],
) {
  return {
    categoryId,
    targetCents,
    spentCents,
    envelopePaidCents: 0,
    remainingCents: targetCents - spentCents,
    status,
  } as BudgetLineDto
}

const own = {
  items: [
    line(GROCERIES, 40_000, 20_000, 'ok'),
    line(LEISURE, 10_000, 15_000, 'over'),
  ],
  totals: {
    targetCents: 50_000,
    spentCents: 35_000,
    envelopePaidCents: 0,
    remainingCents: 15_000,
    percentUsed: 70,
    overCount: 1,
    warningCount: 0,
  },
} as BudgetMonthDto

describe('BudgetSummary', () => {
  it('says what is left of every target', () => {
    render(<BudgetSummary data={own} />)
    expect(screen.getByText('Reste à dépenser')).toBeInTheDocument()
    expect(screen.getByText(/^150\s€$/)).toBeInTheDocument()
  })
})
