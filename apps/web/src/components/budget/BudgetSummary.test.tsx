import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type {
  BudgetLineDto,
  BudgetMonthDto,
  SharedBudgetMonthDto,
} from '#/api/types.gen'
import { BudgetSummary } from './BudgetSummary'

/** Synthetic figures only. */
const GROCERIES = '00000000-0000-4000-8000-0000000000a1'
const LEISURE = '00000000-0000-4000-8000-0000000000a2'

function line(
  categoryId: string,
  targetCents: number,
  spentCents: number,
  status: BudgetLineDto['status'],
) {
  return {
    categoryId,
    targetCents,
    spentCents,
    envelopePaidCents: 0,
    remainingCents: targetCents - spentCents,
    status,
  } as BudgetLineDto
}

const own = {
  items: [
    line(GROCERIES, 40_000, 20_000, 'ok'),
    line(LEISURE, 10_000, 15_000, 'over'),
  ],
  totals: {
    targetCents: 50_000,
    spentCents: 35_000,
    envelopePaidCents: 0,
    remainingCents: 15_000,
    percentUsed: 70,
    overCount: 1,
    warningCount: 0,
  },
} as BudgetMonthDto

const shared = {
  id: '00000000-0000-4000-8000-0000000000b1',
  partnerName: 'Sam',
  members: [
    { member: 'me', name: 'Vous' },
    { member: 'partner', name: 'Sam' },
  ],
  lines: [{ categoryIds: [GROCERIES] }],
  totals: {
    targetCents: 60_000,
    spentCents: 23_500,
    remainingCents: 36_500,
    overCount: 0,
    warningCount: 0,
  },
} as SharedBudgetMonthDto

describe('BudgetSummary with a shared budget (#562)', () => {
  it('counts the shared lines, and a mapped category only there', () => {
    render(<BudgetSummary data={own} shared={[shared]} />)
    // Own without groceries (−50 €) + shared (365 €).
    expect(screen.getByText(/^315\s€$/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /dont 365\s€ avec Sam/ }),
    ).toBeInTheDocument()
  })

  it('opens the shared budget from « dont … avec … »', async () => {
    const onOpenShared = vi.fn()
    render(
      <BudgetSummary
        data={own}
        shared={[shared]}
        onOpenShared={onOpenShared}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /avec Sam/ }))
    expect(onOpenShared).toHaveBeenCalledWith(shared.id)
  })
})
