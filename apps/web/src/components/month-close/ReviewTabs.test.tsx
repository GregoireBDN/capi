import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ReviewTabs } from './ReviewTabs'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string>
    children: ReactNode
  }) => {
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${to}?${query}` : to} {...props}>
        {children}
      </a>
    )
  },
}))

// 4 December 2026 in Paris: the month review opens on November.
const NOW = new Date('2026-12-04T12:00:00Z')

function links(ui: ReactNode) {
  render(ui)
  const tabs = within(screen.getByRole('navigation', { name: 'Bilans' }))
  return {
    month: tabs.getByRole('link', { name: 'Mois' }),
    year: tabs.getByRole('link', { name: 'Année' }),
  }
}

describe('ReviewTabs (#712)', () => {
  it('carries the month’s year to Année, the current tab marked', () => {
    const { month, year } = links(
      <ReviewTabs current="month" month="2025-03" now={NOW} />,
    )
    expect(month).toHaveAttribute('aria-current', 'page')
    expect(month).toHaveAttribute('href', '/month-review?month=2025-03')
    expect(year).toHaveAttribute('href', '/year-review?year=2025')
    expect(year).not.toHaveAttribute('aria-current')
  })

  it('carries the default month’s year when none is in the URL', () => {
    const { year } = links(<ReviewTabs current="month" now={NOW} />)
    expect(year).toHaveAttribute('href', '/year-review?year=2026')
  })

  it('opens a past year’s December from Année', () => {
    const { month, year } = links(
      <ReviewTabs current="year" year={2025} now={NOW} />,
    )
    expect(year).toHaveAttribute('aria-current', 'page')
    expect(month).toHaveAttribute('href', '/month-review?month=2025-12')
  })

  it('opens the default month from this year', () => {
    const { month } = links(<ReviewTabs current="year" year={2026} now={NOW} />)
    expect(month).toHaveAttribute('href', '/month-review')
  })

  it('never opens a month after this one', () => {
    // January 2027: the default month is December 2026, this year is 2027.
    const { month } = links(
      <ReviewTabs
        current="year"
        year={2027}
        now={new Date('2027-01-10T12:00:00Z')}
      />,
    )
    expect(month).toHaveAttribute('href', '/month-review?month=2027-01')
  })
})
