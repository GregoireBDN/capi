import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PatrimoineTabs } from './PatrimoineTabs'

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

describe('PatrimoineTabs (#713)', () => {
  it('opens Épargne at /savings from Comptes, the current tab marked', () => {
    render(<PatrimoineTabs current="accounts" />)
    const tabs = within(screen.getByRole('navigation', { name: 'Patrimoine' }))
    expect(tabs.getByRole('link', { name: 'Comptes' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    const savings = tabs.getByRole('link', { name: 'Épargne' })
    expect(savings).toHaveAttribute('href', '/savings')
    expect(savings).not.toHaveAttribute('aria-current')
  })

  it("keeps Épargne's month on its tab, none on Comptes", () => {
    render(<PatrimoineTabs current="savings" month="2026-10" />)
    const tabs = within(screen.getByRole('navigation', { name: 'Patrimoine' }))
    expect(tabs.getByRole('link', { name: 'Comptes' })).toHaveAttribute(
      'href',
      '/accounts',
    )
    expect(tabs.getByRole('link', { name: 'Épargne' })).toHaveAttribute(
      'href',
      '/savings?month=2026-10',
    )
  })
})
