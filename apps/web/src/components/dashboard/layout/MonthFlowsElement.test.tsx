import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { MonthFlowsElement } from './MonthFlowsElement'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

function overview(
  incomeCents: number,
  expenseCents: number,
  status: 'complete' | 'partial' | 'empty' = 'partial',
) {
  return {
    current: {
      incomeCents,
      expenseCents,
      netCents: incomeCents + expenseCents,
    },
    period: { status },
  } as unknown as DashboardOverviewDto
}

/** The two bars' fills: income first, then expenses. */
const fills = () =>
  screen
    .getAllByTestId('month-bar')
    .map((bar) => bar.firstElementChild as HTMLElement | null)

describe('MonthFlowsElement', () => {
  it('shows money in (green) and out (orange) in proportion', () => {
    render(<MonthFlowsElement overview={overview(341_700, -230_500)} />)
    expect(screen.getByTestId('month-saved').textContent).toMatch(
      /^\+1\s112\s€$/,
    )
    const [income, expense] = fills()
    expect(income!.style.width).toBe('100%')
    expect(income!.style.getPropertyValue('--fill')).toBe('var(--chart-income)')
    expect(expense!.style.width).toMatch(/^67\.4\d*%$/)
    expect(expense!.style.getPropertyValue('--fill')).toBe(
      'var(--chart-expense)',
    )
  })

  it('makes the expenses the full bar when they are larger, the figure in ink', () => {
    render(<MonthFlowsElement overview={overview(186_000, -221_000)} />)
    expect(screen.getByTestId('month-saved').className).toContain(
      'text-foreground',
    )
    const [income, expense] = fills()
    expect(expense!.style.width).toBe('100%')
    expect(income!.style.width).toMatch(/^84\.1\d*%$/)
  })

  it('leaves the expense bar empty when nothing went out', () => {
    render(<MonthFlowsElement overview={overview(12_000, 0)} />)
    expect(fills()[1]).toBeNull()
  })

  it('says so while the month is empty', () => {
    render(<MonthFlowsElement overview={overview(0, 0, 'empty')} />)
    expect(screen.getByText('Pas encore d’opérations')).toBeTruthy()
    expect(screen.queryByTestId('month-bar')).toBeNull()
  })
})
