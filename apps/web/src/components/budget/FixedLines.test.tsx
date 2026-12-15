import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type {
  BudgetCategoryFixedChargesDto,
  BudgetLineDto,
} from '#/api/types.gen'
import { FixedLines, isFixedLine } from './FixedLines'

/** Text with its narrow spaces made plain. */
const text = (s: string | null) => (s ?? '').replace(/\s/g, ' ')

/** Synthetic figures only. */
const line = (targetCents: number, spentCents: number) =>
  ({
    categoryId: '00000000-0000-4000-8000-0000000000c1',
    name: 'Loyer',
    icon: 'house',
    color: null,
    targetCents,
    spentCents,
    remainingCents: targetCents - spentCents,
    status: spentCents > targetCents ? 'over' : 'ok',
  }) as BudgetLineDto

const charges = (fixedCents: number, toComeCents = 0) =>
  ({
    categoryId: '00000000-0000-4000-8000-0000000000c1',
    charges: [
      {
        recurringItemId: 'r',
        name: 'Bailleur',
        amountCents: fixedCents,
        charged: true,
        on: '2026-12-05',
      },
    ],
    fixedCents,
    toComeCents,
  }) as BudgetCategoryFixedChargesDto

describe('Fixes (2026-12-15)', () => {
  it('counts a budget as fixed when its charges make half its target', () => {
    expect(isFixedLine(line(95_000, 0), charges(47_500))).toBe(true)
    expect(isFixedLine(line(12_000, 0), charges(4_600))).toBe(false)
    expect(isFixedLine(line(45_000, 0), undefined)).toBe(false)
  })

  it('shows ✓ once everything is booked, else what is still to come', () => {
    const item = line(95_000, 95_000)
    const { rerender } = render(
      <FixedLines
        items={[item]}
        fixed={new Map([[item.categoryId, charges(95_000)]])}
        onOpen={vi.fn()}
        spaced={false}
      />,
    )
    const list = screen.getByRole('list', { name: 'Budgets fixes' })
    expect(
      within(list).getByRole('img', { name: 'tout est passé' }),
    ).toBeInTheDocument()
    rerender(
      <FixedLines
        items={[item]}
        fixed={new Map([[item.categoryId, charges(95_000, 47_500)]])}
        onOpen={vi.fn()}
        spaced={false}
      />,
    )
    expect(
      text(screen.getByRole('list', { name: 'Budgets fixes' }).textContent),
    ).toContain('475 € à venir')
  })
})
