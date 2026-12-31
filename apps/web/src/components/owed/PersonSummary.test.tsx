import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { ContactOwedDto, ExpectedRepaymentDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { PersonSummary, PersonWay } from './PersonSummary'
import { comingOutTotal, comingTotal } from './coming'

const api = vi.hoisted(() => ({ contactsControllerPayAhead: vi.fn() }))
vi.mock('#/api', () => api)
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
    owedToMe: { open: [], history: [] },
    iOwe: { open: [], history: [] },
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
        onPayAhead={onPayAhead}
      />,
    )
    expect(
      screen.getByRole('region', { name: 'Maelis vous doit' }),
    ).toBeInTheDocument()
    // 17,50 € today while her charges load.
    expect(
      text(document.querySelector('[data-slot="answer-figure-value"]')!),
    ).toBe('17,50 €')
    expect(screen.queryByText('Compenser')).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByText('Voir le remboursement'))
    expect(onPayAhead).toHaveBeenCalled()
  })

  it('has no « Compenser » even both ways: the refund nets it (#1230)', () => {
    renderWithClient(
      <PersonSummary
        data={person(56588, 49200, [], { contactId: 'c' })}
        onPayAhead={vi.fn()}
      />,
    )
    expect(
      text(document.querySelector('[data-slot="answer-figure-value"]')!),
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

  it('says what he owes, the payer first', () => {
    renderWithClient(
      <>
        <PersonWay data={person(0, 1200)} />
        <PersonSummary data={person(0, 1200)} onPayAhead={vi.fn()} />
      </>,
    )
    expect(
      screen.getByRole('region', { name: 'Vous devez à Maelis' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Vous lui devez')).toBeInTheDocument()
  })

  it('says the refund’s own total, the charges to come included', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-19T10:00:00Z'))
    const rent = {
      ...charge('Loyer', 47500, 0, '2027-01-05'),
      month: '2027-01',
    }
    api.contactsControllerPayAhead.mockResolvedValue(
      ok({ charges: [rent], moneyIn: [] }),
    )
    renderWithClient(<PersonSummary data={person(0, 0)} onPayAhead={vi.fn()} />)
    expect(await screen.findByText('475 €')).toBeInTheDocument()
    // Nothing open today: the whole bar is to come.
    expect(
      screen.getByRole('img', { name: /475.€ le 5 janv/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('region', { name: 'Maelis vous doit' }),
    ).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('says what is open today and what is to come under the figure', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-19T10:00:00Z'))
    const rent = {
      ...charge('Loyer', 47500, 0, '2027-01-05'),
      month: '2027-01',
    }
    api.contactsControllerPayAhead.mockResolvedValue(
      ok({ charges: [rent], moneyIn: [] }),
    )
    const open = [
      { id: 'r', leftCents: 7388, payments: [], date: '2026-12-02' },
    ]
    renderWithClient(
      <PersonSummary
        data={{ ...person(7388, 0), owedToMe: { open, history: [] } } as never}
        onPayAhead={vi.fn()}
      />,
    )
    expect(await screen.findByText('548,88 €')).toBeInTheDocument()
    expect(
      text(document.querySelector('[data-slot="person-summary-made"]')!),
    ).toBe('73,88 € aujourd’hui475 € le 5 janv.')
    vi.useRealTimers()
  })

  it('is « Tout est déjà payé » when nothing is open nor to come', () => {
    renderWithClient(<PersonSummary data={person(0, 0)} onPayAhead={vi.fn()} />)
    expect(screen.getByText('Tout est déjà payé')).toBeInTheDocument()
  })
})
