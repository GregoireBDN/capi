import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { OwedSummaryDto } from '#/api/types.gen'
import { ok, renderWithClient } from '#/components/import/test-fixtures'
import { OwedPage } from './OwedPage'

const api = vi.hoisted(() => ({
  owedControllerSummary: vi.fn(),
  contactsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  contactsControllerCreateOffset: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

const SAM = 'a0000000-0000-4000-8000-000000000002'

/** Sam owes 75 € and is owed 30 €: two lists, 45 € net, an offset to propose. Synthetic. */
const summary: OwedSummaryDto = {
  today: '2026-11-20',
  month: '2026-11',
  owedToMe: {
    totalCents: 7500,
    contacts: [
      {
        contactId: SAM,
        name: 'Sam',
        owedCents: 7500,
        openCount: 2,
        oldestOpenDate: '2026-10-05',
        oldestOpenDays: 46,
        netCents: 4500,
        linked: false,
        newCount: 0,
      },
    ],
    settled: [],
  },
  iOwe: {
    totalCents: 3000,
    contacts: [
      {
        contactId: SAM,
        name: 'Sam',
        owedCents: 3000,
        openCount: 1,
        oldestOpenDate: '2026-11-12',
        oldestOpenDays: 8,
        netCents: 4500,
        linked: false,
        newCount: 0,
      },
    ],
    settled: [],
  },
  expected: [],
  linkRequests: [],
  offers: [
    {
      contactId: SAM,
      contactName: 'Sam',
      owedToMeCents: 7500,
      iOweCents: 3000,
      amountCents: 3000,
      alwaysOffset: false,
      items: [],
    },
  ],
}

function text(element: HTMLElement) {
  return element.textContent.replace(/\s/g, ' ')
}

describe('OwedPage (#359, « B. Deux listes »)', () => {
  beforeEach(() => {
    api.owedControllerSummary.mockResolvedValue(ok(summary))
    api.contactsControllerList.mockResolvedValue(ok([]))
    api.categoriesControllerList.mockResolvedValue(ok([]))
  })

  it('shows Sam in « On me doit » with 75 €, then in « Je dois » with 30 €', async () => {
    const { unmount } = renderWithClient(
      <OwedPage side="owed" onSideChange={vi.fn()} />,
    )
    const row = await screen.findByRole('link', { name: /Sam/ })
    expect(text(row)).toContain('75,00 €')
    // Owed both ways: the net beside the figure (#484).
    expect(text(row)).toContain('net : Sam vous doit 45,00 €')
    // An item older than 30 days.
    expect(text(row)).toContain('depuis 46 j')

    unmount()
    renderWithClient(<OwedPage side="owe" onSideChange={vi.fn()} />)
    expect(text(await screen.findByRole('link', { name: /Sam/ }))).toContain(
      '30,00 €',
    )
  })

  it('shows this month’s shared charges not booked yet beside what is owed, never in it (as on the person’s page)', async () => {
    const CAMILLE = 'a0000000-0000-4000-8000-000000000003'
    api.owedControllerSummary.mockResolvedValue(
      ok({
        ...summary,
        expected: [
          {
            recurringItemId: 'a0000000-0000-4000-8000-000000000010',
            name: 'Loyer',
            contactId: CAMILLE,
            contactName: 'Camille',
            accountId: 'a0000000-0000-4000-8000-000000000020',
            expectedCents: 45000,
            receivedCents: 0,
            date: '2026-11-30',
            status: 'expected',
            receivableId: null,
            month: '2026-12',
            categoryColor: null,
            categoryIcon: null,
            advances: [],
          },
          {
            // Booked: already in Sam's 75 €, never counted twice.
            recurringItemId: 'a0000000-0000-4000-8000-000000000011',
            name: 'Fibre',
            contactId: SAM,
            contactName: 'Sam',
            accountId: 'a0000000-0000-4000-8000-000000000020',
            expectedCents: 1500,
            receivedCents: 0,
            date: '2026-11-30',
            status: 'expected',
            receivableId: 'a0000000-0000-4000-8000-000000000030',
            month: '2026-12',
            categoryColor: null,
            categoryIcon: null,
            advances: [],
          },
        ],
      } satisfies OwedSummaryDto),
    )
    renderWithClient(<OwedPage side="owed" onSideChange={vi.fn()} />)
    const camille = await screen.findByRole('link', { name: /Camille/ })
    // Camille owes nothing yet: 0 €, the 450 € to come beside it.
    expect(text(camille)).toContain('0,00 €')
    expect(text(camille)).toContain('+450,00 € prévus le 30 nov.')
    expect(text(screen.getByRole('link', { name: /Sam/ }))).toContain('75,00 €')
    // The total is what is owed now; the 450 € to come apart.
    expect(
      screen.getByText('75,00 €', { selector: 'span.text-2xl' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('+450,00 €', { selector: 'span.flex' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Personne ne vous doit rien'),
    ).not.toBeInTheDocument()
  })

  it('says it in one line when nobody owes anything', async () => {
    api.owedControllerSummary.mockResolvedValue(
      ok({
        ...summary,
        owedToMe: { totalCents: 0, contacts: [], settled: [] },
        offers: [],
      } satisfies OwedSummaryDto),
    )
    renderWithClient(<OwedPage side="owed" onSideChange={vi.fn()} />)
    expect(
      await screen.findByText('Personne ne vous doit rien'),
    ).toBeInTheDocument()
  })

  it('proposes the offset: « Compenser » settles it, « Ignorer » leaves it (#484)', async () => {
    const user = userEvent.setup()
    api.contactsControllerCreateOffset.mockResolvedValue(
      ok({
        id: 'a0000000-0000-4000-8000-000000000070',
        contactId: SAM,
        amountCents: 3000,
        offsetOn: '2026-11-20',
        automatic: false,
      }),
    )
    const { unmount } = renderWithClient(
      <OwedPage side="owed" onSideChange={vi.fn()} />,
    )
    expect(
      await screen.findByText(/^Après compensation : .*Sam/),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Compenser' }))
    expect(api.contactsControllerCreateOffset).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SAM }, body: {} }),
    )

    unmount()
    renderWithClient(<OwedPage side="owed" onSideChange={vi.fn()} />)
    await user.click(await screen.findByRole('button', { name: 'Ignorer' }))
    expect(screen.queryByText(/^Après compensation/)).not.toBeInTheDocument()
  })

  it('switches lists with the segmented control', async () => {
    const user = userEvent.setup()
    const onSideChange = vi.fn()
    renderWithClient(<OwedPage side="owed" onSideChange={onSideChange} />)
    await user.click(screen.getByRole('radio', { name: 'Je dois' }))
    expect(onSideChange).toHaveBeenCalledWith('owe')
  })
})
