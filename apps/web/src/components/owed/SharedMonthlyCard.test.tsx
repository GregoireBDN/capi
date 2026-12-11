import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ContactSharedItemDto } from '#/api/types.gen'
import { SharedMonthlyCard } from './SharedMonthlyCard'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    className,
  }: {
    children: ReactNode
    className?: string
  }) => (
    <a href="/subscriptions" className={className}>
      {children}
    </a>
  ),
}))

function item(
  name: string,
  direction: ContactSharedItemDto['direction'],
  monthlyCents: number,
): ContactSharedItemDto {
  return {
    recurringItemId: `id-${name}`,
    name,
    direction,
    categoryColor: null,
    monthlyCents,
    share: {
      contactId: 'c',
      contactName: 'Camille',
      bps: 5_000,
      amountCents: null,
      from: '2026-12-01',
    },
  }
}

describe('SharedMonthlyCard', () => {
  it('shows one row per shared charge and both monthly totals', () => {
    render(
      <SharedMonthlyCard
        items={[
          item('Loyer', 'debit', 47_500),
          item('Netflix', 'debit', 750),
          item('Aide logement', 'credit', 12_300),
        ]}
      />,
    )
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getByText('+482,50 €')).toBeTruthy()
    expect(screen.getByText('−123 €')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Loyer.*475/ })).toBeTruthy()
  })

  it('leaves out an empty direction total', () => {
    render(<SharedMonthlyCard items={[item('Netflix', 'debit', 750)]} />)
    expect(screen.queryByText(/^−/)).toBeNull()
  })
})
