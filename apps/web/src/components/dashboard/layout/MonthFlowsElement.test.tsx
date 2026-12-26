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

const parts = () =>
  Array.from(screen.getByTestId('month-bar').children) as HTMLElement[]

describe('MonthFlowsElement', () => {
  it('pulls money in (blue, left) against money out (pale blue, right)', () => {
    render(<MonthFlowsElement overview={overview(341_700, -230_500)} />)
    expect(screen.getByTestId('month-saved').textContent).toMatch(
      /^\+1\s112\s€$/,
    )
    const [income, expense] = parts()
    expect(income.style.flexGrow).toMatch(/^0\.597\d*$/)
    // The app's blue against the same blue, pale (owner, 2026-12-26).
    expect(income.className).toContain('bg-primary ')
    expect(expense.className).toContain('bg-primary/25')
    // Each amount written in its own part.
    expect(income).toHaveTextContent(/3\s417\s€/)
    expect(expense).toHaveTextContent(/2\s305\s€/)
  })

  it('gives the expenses the larger side when they win, the figure in ink', () => {
    render(<MonthFlowsElement overview={overview(186_000, -221_000)} />)
    expect(
      screen
        .getByTestId('month-saved')
        .querySelector('[data-slot="answer-figure-value"]')!.className,
    ).toContain('text-foreground')
    expect(parts()[0].style.flexGrow).toMatch(/^0\.457\d*$/)
  })

  it('keeps « 0 € » on the side with nothing, the rest all blue', () => {
    render(<MonthFlowsElement overview={overview(12_000, 0)} />)
    const [income, expense] = parts()
    expect(income.style.flexGrow).toBe('1')
    expect(expense.style.flexGrow).toBe('0')
    expect(expense).toHaveTextContent(/s0\s€$/)
  })

  it('says so while the month is empty', () => {
    render(<MonthFlowsElement overview={overview(0, 0, 'empty')} />)
    expect(screen.getByText('Pas encore d’opérations')).toBeTruthy()
    expect(screen.queryByTestId('month-bar')).toBeNull()
  })
})
