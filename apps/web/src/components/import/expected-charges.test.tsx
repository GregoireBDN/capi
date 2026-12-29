import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ManualExpenseMatchDto } from '#/api'
import { buildCommitPayload, EMPTY_CHOICES } from '@capi/shared/import-preview'
import { statementDecisions } from '@capi/shared/statement-preview'
import { DecisionPile } from './DecisionPile'
import type { StatementDecision } from './DecisionPile'
import { ReplacedCharges } from './ReplacedCharges'
import { pendingDetail, previewRows } from './test-fixtures'

// Synthetic data only (#661).
const charge = (
  id: string,
  amountCents: number,
  name = 'Streamfake',
): ManualExpenseMatchDto => ({
  id,
  bookingDate: '2026-12-05',
  amountCents,
  rawLabel: name,
  categoryId: null,
  expected: { recurringItemId: 'r1', name, on: '2026-12-05' },
})

describe('expected charges (#661)', () => {
  it('shows a new price with both amounts', () => {
    render(
      <ReplacedCharges
        rows={[
          {
            ...previewRows[0],
            amountCents: -1349,
            manualMatch: charge('e1', -1099),
          },
        ]}
      />,
    )
    expect(screen.getByText('Streamfake')).toBeInTheDocument()
    expect(screen.getByText('13,49 €')).toBeInTheDocument()
    expect(screen.getByText(/10,99/)).toBeInTheDocument()
  })

  it('shows an income as money in', () => {
    render(
      <ReplacedCharges
        rows={[
          {
            ...previewRows[0],
            amountCents: 210000,
            manualMatch: charge('e1', 210000, 'Fake Employer'),
          },
        ]}
      />,
    )
    expect(screen.getByText(/^\+2.100,00/)).toBeInTheDocument()
  })

  it('asks about a missing charge, one card at a time', () => {
    const onAnswer = vi.fn()
    const [first, second] = statementDecisions({
      rows: [],
      missingExpected: [charge('e2', -1099), charge('e3', -700, 'Gymfake')],
    })
    const pile = (waiting: StatementDecision[], answered: number) => (
      <DecisionPile
        waiting={waiting}
        answered={answered}
        categories={[]}
        choices={EMPTY_CHOICES}
        detail={{ ...pendingDetail, periodEnd: '2026-12-31' }}
        onAnswer={onAnswer}
        onUndo={vi.fn()}
      />
    )
    const { rerender } = render(pile([first, second], 0))
    expect(screen.getByText('Pas prélevé le 5')).toBeInTheDocument()
    expect(screen.queryByText('Gymfake')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Revenir' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Résilier' }))
    expect(onAnswer).toHaveBeenCalledWith(first, 'end')
    rerender(pile([second], 1))
    expect(screen.getByText('Gymfake')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Revenir' })).toBeInTheDocument()
  })

  it('sends only the decisions that change something', () => {
    expect(
      buildCommitPayload([], {
        ...EMPTY_CHOICES,
        expected: { e1: 'end', e2: 'keep', e3: 'delete' },
      }).expectedDecisions,
    ).toEqual([
      { transactionId: 'e1', action: 'end' },
      { transactionId: 'e3', action: 'delete' },
    ])
    expect(buildCommitPayload([], EMPTY_CHOICES)).not.toHaveProperty(
      'expectedDecisions',
    )
  })
})
