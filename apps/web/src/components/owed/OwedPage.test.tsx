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

/** Sam owes 75 € and is owed 30 €: one line, +45 € net, an offset to propose. Synthetic. */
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

describe('OwedPage (#359, « A · Balance » #1070)', () => {
  beforeEach(() => {
    api.owedControllerSummary.mockResolvedValue(ok(summary))
    api.contactsControllerList.mockResolvedValue(ok([]))
    api.categoriesControllerList.mockResolvedValue(ok([]))
  })

  it('shows both totals face to face and Sam once, with the net', async () => {
    renderWithClient(<OwedPage />)
    const row = await screen.findByRole('link', { name: /Sam/ })
    expect(text(row)).toContain('vous doit +45 €')
    expect(screen.getAllByRole('link', { name: /Sam/ })).toHaveLength(1)
    expect(text(screen.getByText('On me doit').parentElement!)).toContain('75 €')
    expect(text(screen.getByText('Je dois').parentElement!)).toContain('30 €')
    // No tabs any more.
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('shows an orange minus for someone the owner owes', async () => {
    api.owedControllerSummary.mockResolvedValue(
      ok({
        ...summary,
        owedToMe: { totalCents: 0, contacts: [], settled: [] },
        offers: [],
      } satisfies OwedSummaryDto),
    )
    renderWithClient(<OwedPage />)
    expect(text(await screen.findByRole('link', { name: /Sam/ }))).toContain(
      'vous lui devez −30 €',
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
    renderWithClient(<OwedPage />)
    const camille = await screen.findByRole('link', { name: /Camille/ })
    // Camille owes nothing yet: ✓ 0 €, the 450 € to come under her name.
    expect(text(camille)).toContain('0,00 €')
    expect(text(camille)).toContain('À venir : 450,00 € le 30 nov.')
    expect(text(screen.getByRole('link', { name: /Sam/ }))).toContain(
      '+45 €',
    )
    // The total is what is owed now; the 450 € to come never in it.
    expect(text(screen.getByText('On me doit').parentElement!)).toContain('75 €')
  })

  it('says it in one line when nothing is shared with anyone', async () => {
    api.owedControllerSummary.mockResolvedValue(
      ok({
        ...summary,
        owedToMe: { totalCents: 0, contacts: [], settled: [] },
        iOwe: { totalCents: 0, contacts: [], settled: [] },
        offers: [],
      } satisfies OwedSummaryDto),
    )
    renderWithClient(<OwedPage />)
    expect(
      await screen.findByText('Rien à régler avec personne'),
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
    const { unmount } = renderWithClient(<OwedPage />)
    expect(
      await screen.findByText(/^Après compensation : .*Sam/),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Compenser' }))
    expect(api.contactsControllerCreateOffset).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: SAM }, body: {} }),
    )

    unmount()
    renderWithClient(<OwedPage />)
    await user.click(await screen.findByRole('button', { name: 'Ignorer' }))
    expect(screen.queryByText(/^Après compensation/)).not.toBeInTheDocument()
  })
})
