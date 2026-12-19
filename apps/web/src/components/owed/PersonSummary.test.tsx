import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ContactOwedDto, ExpectedRepaymentDto } from '#/api/types.gen'
import { renderWithClient } from '#/components/import/test-fixtures'
import { PersonSummary } from './PersonSummary'
import { comingOutTotal, comingTotal } from './coming'

vi.mock('#/api', () => ({}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Synthetic people and charges. */
function charge(
  name: string,
  expectedCents: number,
  receivedCents: number,
  date: string,
): ExpectedRepaymentDto {
  return {
    recurringItemId: `id-${name}`,
    name,
    contactId: 'c',
    contactName: 'Maelis',
    accountId: 'a',
    expectedCents,
    receivedCents,
    date,
    status: 'expected',
    receivableId: null,
    month: '2026-12',
    categoryColor: null,
    categoryIcon: null,
    advances: [],
  }
}

function person(
  owedToMeCents: number,
  iOweCents: number,
  expected: ExpectedRepaymentDto[] = [],
  offer: unknown = null,
): ContactOwedDto {
  return {
    contact: {
      id: 'c',
      name: 'Maelis',
      owedToMeCents,
      iOweCents,
      link: null,
      archivedAt: null,
    },
    expected,
    sharedItems: [],
    offer,
  } as unknown as ContactOwedDto
}

const text = (element: HTMLElement) => element.textContent.replace(/\s/g, ' ')

describe('PersonSummary (#1179, #1175)', () => {
  it('sums the charges still to come, net of what was paid ahead', () => {
    expect(
      comingTotal([
        charge('Netflix', 675, 0, '2026-12-20'),
        charge('Fibre', 1499, 500, '2026-12-31'),
        charge('Loyer', 47500, 47500, '2026-12-05'),
      ]),
    ).toEqual({ cents: 1674, date: '2026-12-31' })
    expect(comingTotal([])).toBeNull()
  })

  it('shows today’s figure, the month-end total and « Voir le remboursement »', async () => {
    const onPayAhead = vi.fn()
    renderWithClient(
      <PersonSummary
        data={person(1750, 0, [charge('Netflix', 2932, 0, '2026-12-31')])}
        header={null}
        onPayAhead={onPayAhead}
      />,
    )
    expect(
      screen.getByRole('region', { name: 'Maelis vous doit' }),
    ).toBeInTheDocument()
    // 17,50 € today, 46,82 € once the charge comes.
    expect(
      text(document.querySelector('[data-slot="person-summary-value"]')!),
    ).toBe('17,50 €')
    expect(
      screen.getByText(/31 déc\. · Maelis vous devra 46,82\s€/),
    ).toBeInTheDocument()
    expect(screen.queryByText('Compenser')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByText('Voir le remboursement'))
    expect(onPayAhead).toHaveBeenCalled()
  })

  it('has no « Compenser » even both ways: the refund nets it (#1230)', () => {
    renderWithClient(
      <PersonSummary
        data={person(56588, 49200, [], { contactId: 'c' })}
        header={null}
        onPayAhead={vi.fn()}
      />,
    )
    expect(
      text(document.querySelector('[data-slot="person-summary-value"]')!),
    ).toBe('73,88 €')
    expect(screen.queryByText('Compenser')).not.toBeInTheDocument()
    // The transfer sheet nets both ways, so it is there too (#1178).
    expect(screen.getByText('Voir le remboursement')).toBeInTheDocument()
    expect(screen.queryByText(/vous devra/)).not.toBeInTheDocument()
  })

  it('counts the charges they pay for him still ahead this month (#1027)', () => {
    const paidByThem = (dayOfMonth: number, startsOn: string | null = null) =>
      ({
        direction: 'credit',
        contactChargeId: `c${dayOfMonth}`,
        dayOfMonth,
        startsOn,
        monthlyCents: 1500,
      }) as unknown as ContactOwedDto['sharedItems'][number]
    expect(
      comingOutTotal(
        [
          paidByThem(5),
          paidByThem(20),
          paidByThem(31),
          paidByThem(28, '2027-01-28'),
        ],
        '2026-12-17',
      ),
    ).toEqual({ cents: 3000, date: '2026-12-31' })
    expect(comingOutTotal([paidByThem(5)], '2026-12-17')).toBeNull()
  })

  it('says what he gives back on the cover', () => {
    renderWithClient(
      <PersonSummary
        data={person(0, 1200)}
        header={null}
        onPayAhead={vi.fn()}
      />,
    )
    expect(
      screen.getByRole('region', { name: 'Vous devez à Maelis' }),
    ).toBeInTheDocument()
    expect(screen.getByText('À lui rendre')).toBeInTheDocument()
  })

  it('is « Tout est réglé » when nothing is open nor to come', () => {
    renderWithClient(
      <PersonSummary data={person(0, 0)} header={null} onPayAhead={vi.fn()} />,
    )
    expect(screen.getByText('Tout est réglé')).toBeInTheDocument()
  })
})
