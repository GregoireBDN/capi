import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type {
  ContactSharedItemDto,
  ExpectedRepaymentDto,
} from '#/api/types.gen'
import { SharedMonthlyCard } from './SharedMonthlyCard'

const api = vi.hoisted(() => ({ contactChargesControllerStop: vi.fn() }))
vi.mock('#/api', () => api)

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
    contactChargeId: null,
    startsOn: null,
    dayOfMonth: null,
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

function text(element: HTMLElement) {
  return element.textContent.replace(/\s/g, ' ')
}

function due(name: string, receivedCents: number): ExpectedRepaymentDto {
  return {
    recurringItemId: `id-${name}`,
    name,
    contactId: 'c',
    contactName: 'Camille',
    accountId: 'a',
    expectedCents: 750,
    receivedCents,
    date: '2026-12-31',
    status: 'expected',
    receivableId: null,
    month: '2026-12',
    categoryColor: null,
    categoryIcon: null,
    advances: [],
  }
}

describe('SharedMonthlyCard', () => {
  it('shows the day of a charge to come, a check once paid ahead', () => {
    render(
      <SharedMonthlyCard
        name="Camille"
        items={[item('Netflix', 'debit', 750), item('Fibre', 'debit', 750)]}
        expected={[due('Netflix', 0), due('Fibre', 750)]}
      />,
    )
    expect(text(screen.getByRole('link', { name: /Netflix/ }))).toContain(
      'Prévu le 31 déc.',
    )
    expect(screen.getByRole('img', { name: 'Réglé d’avance' })).toBeTruthy()
  })

  it('shows the net per month, then each side apart with its sum', () => {
    render(
      <SharedMonthlyCard
        name="Camille"
        items={[
          item('Loyer', 'debit', 47_500),
          item('Netflix', 'debit', 750),
          item('Aide logement', 'credit', 12_300),
        ]}
      />,
    )
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(text(screen.getByText('Chaque mois').parentElement!)).toContain(
      '+359,50 €',
    )
    expect(
      text(screen.getByRole('heading', { name: /Camille vous doit/ })),
    ).toContain('+482,50 €')
    expect(
      text(screen.getByRole('heading', { name: /Vous lui devez/ })),
    ).toContain('−123 €')
    expect(screen.getByRole('link', { name: /Loyer.*475/ })).toBeTruthy()
  })

  it('does not split one way only', () => {
    render(
      <SharedMonthlyCard
        name="Camille"
        items={[item('Netflix', 'debit', 750)]}
      />,
    )
    expect(screen.queryByRole('heading', { name: /vous doit/ })).toBeNull()
    expect(screen.queryByText(/−/)).toBeNull()
  })

  it('shows a charge she pays with its day, and stops it (#1027)', async () => {
    const user = userEvent.setup()
    api.contactChargesControllerStop.mockResolvedValue(ok({ id: 'charge-1' }))
    renderWithClient(
      <SharedMonthlyCard
        name="Camille"
        items={[
          {
            ...item('Salle de sport', 'credit', 1_500),
            recurringItemId: null,
            contactChargeId: 'charge-1',
            dayOfMonth: 5,
            share: null,
          },
        ]}
      />,
    )
    const pill = screen.getByRole('button', { name: /Salle de sport/ })
    expect(text(pill)).toContain('Chaque mois 5')
    expect(text(pill)).toContain('15 €')
    await user.click(pill)
    await user.click(screen.getByRole('button', { name: 'Arrêter' }))
    await waitFor(() =>
      expect(api.contactChargesControllerStop).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: 'charge-1' } }),
      ),
    )
  })

  it('shows a charge not started yet with its first day (#1036)', () => {
    renderWithClient(
      <SharedMonthlyCard
        name="Camille"
        items={[
          {
            ...item('Salle de sport', 'credit', 1_500),
            recurringItemId: null,
            contactChargeId: 'charge-1',
            dayOfMonth: 1,
            startsOn: '2027-01-01',
            share: null,
          },
        ]}
      />,
    )
    const pill = screen.getByRole('button', { name: /Salle de sport/ })
    expect(text(pill)).toContain('À partir du 1 janv.')
  })
})
