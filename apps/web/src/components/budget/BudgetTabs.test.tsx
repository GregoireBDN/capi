import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { BudgetTabs } from './BudgetTabs'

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

describe('BudgetTabs (#711)', () => {
  it('opens Abonnements at /subscriptions, the current tab marked', () => {
    render(<BudgetTabs current="budget" month="2026-10" />)
    const tabs = within(screen.getByRole('navigation', { name: 'Budget' }))
    expect(tabs.getByRole('link', { name: 'Budget' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const subscriptions = tabs.getByRole('link', { name: 'Abonnements' })
    // Abonnements has no month: none carried.
    expect(subscriptions).toHaveAttribute('href', '/subscriptions')
    expect(subscriptions).not.toHaveAttribute('aria-current')
  })

  it('goes back to Budget from Abonnements', () => {
    render(<BudgetTabs current="subscriptions" />)
    const tabs = within(screen.getByRole('navigation', { name: 'Budget' }))
    expect(tabs.getByRole('link', { name: 'Budget' })).toHaveAttribute(
      'href',
      '/budget',
    )
    expect(tabs.getByRole('link', { name: 'Abonnements' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
