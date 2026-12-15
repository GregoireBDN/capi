import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SharedBudgetMonthDto } from '#/api/types.gen'
import { SharedBudgetView } from './SharedBudgetView'

/** Synthetic figures only. */
const month: SharedBudgetMonthDto = {
  id: '00000000-0000-4000-8000-000000000001',
  month: '2026-11',
  partnerName: 'Sam',
  state: 'joined',
  members: [
    {
      member: 'me',
      name: 'Vous',
      status: 'complete',
      dataUntil: null,
      syncedAt: null,
      spentCents: 21_000,
    },
    {
      member: 'partner',
      name: 'Sam',
      status: 'partial',
      dataUntil: '2026-11-18',
      syncedAt: null,
      spentCents: 25_000,
    },
  ],
  comparedThrough: 18,
  lines: [
    {
      id: '00000000-0000-4000-8000-000000000002',
      name: 'Sorties',
      icon: 'beer',
      color: '#e87ba4',
      targetCents: 20_000,
      effectiveFrom: '2026-10',
      meCents: 9_500,
      partnerCents: 13_000,
      spentCents: 22_500,
      remainingCents: -2_500,
      comparedCents: 20_000,
      paceCents: 12_000,
      status: 'over',
      categoryIds: [],
      shareDetail: false,
      partnerShares: false,
    },
    {
      id: '00000000-0000-4000-8000-000000000003',
      name: 'Courses',
      icon: 'shopping-cart',
      color: '#1baf7a',
      targetCents: 60_000,
      effectiveFrom: '2026-10',
      meCents: 11_500,
      partnerCents: 12_000,
      spentCents: 23_500,
      remainingCents: 36_500,
      comparedCents: 20_000,
      paceCents: 36_000,
      status: 'under',
      categoryIds: [],
      shareDetail: false,
      partnerShares: false,
    },
  ],
  totals: {
    targetCents: 80_000,
    spentCents: 46_000,
    remainingCents: 34_000,
    overCount: 1,
    warningCount: 0,
  },
}

describe('SharedBudgetView (#562)', () => {
  it('answers what is left for both, each one’s total, a partial month by its day', () => {
    render(
      <SharedBudgetView
        data={month}
        onOpenLine={() => {}}
        onAddLine={() => {}}
      />,
    )
    expect(screen.getByText('Reste à deux')).toBeInTheDocument()
    expect(screen.getByText(/340\s€/)).toBeInTheDocument()
    expect(screen.getByText('connu jusqu’au 18')).toBeInTheDocument()
    expect(
      screen
        .getByRole('button', { name: /^Sorties : 225\s€ sur 200\s€/ })
        .closest('li'),
    ).toHaveAttribute('data-status', 'over')
  })

  it('opens a line’s sheet on a tap', async () => {
    const onOpenLine = vi.fn()
    render(
      <SharedBudgetView
        data={month}
        onOpenLine={onOpenLine}
        onAddLine={() => {}}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /^Courses/ }))
    expect(onOpenLine).toHaveBeenCalledWith(month.lines[1])
  })

  it('asks for a first line when there is none', async () => {
    const onAddLine = vi.fn()
    render(
      <SharedBudgetView
        data={{ ...month, lines: [] }}
        onOpenLine={() => {}}
        onAddLine={onAddLine}
      />,
    )
    expect(screen.getByText('Pas encore de ligne')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: /Ajouter une ligne/ }),
    )
    expect(onAddLine).toHaveBeenCalled()
  })
})
