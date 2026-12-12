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
  it('cuts the income into spent (orange) and kept (green)', () => {
    render(<MonthFlowsElement overview={overview(341_700, -230_500)} />)
    expect(screen.getByTestId('month-saved').textContent).toMatch(
      /^\+1\s112\s€$/,
    )
    const [spent, kept] = parts()
    expect(spent.style.width).toMatch(/^67\.4\d*%$/)
    expect(spent.style.getPropertyValue('--fill')).toBe('var(--chart-expense)')
    expect(kept.style.getPropertyValue('--fill')).toBe('var(--chart-income)')
  })

  it('is all orange when the month spent more than it earned, the figure in ink', () => {
    render(<MonthFlowsElement overview={overview(186_000, -221_000)} />)
    expect(screen.getByTestId('month-saved').className).toContain(
      'text-foreground',
    )
    const [spent, ...others] = parts()
    expect(others).toHaveLength(0)
    expect(spent.style.width).toBe('100%')
    expect(spent.style.getPropertyValue('--fill')).toBe('var(--chart-expense)')
  })

  it('draws only the kept part when nothing went out', () => {
    render(<MonthFlowsElement overview={overview(12_000, 0)} />)
    expect(parts()).toHaveLength(1)
    expect(parts()[0].style.getPropertyValue('--fill')).toBe(
      'var(--chart-income)',
    )
  })

  it('says so while the month is empty', () => {
    render(<MonthFlowsElement overview={overview(0, 0, 'empty')} />)
    expect(screen.getByText('Pas encore d’opérations')).toBeTruthy()
    expect(screen.queryByTestId('month-bar')).toBeNull()
  })
})
