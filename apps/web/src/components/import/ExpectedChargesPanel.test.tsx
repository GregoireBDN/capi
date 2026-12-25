import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ImportPreviewDto, ManualExpenseMatchDto } from '#/api'
import { buildCommitPayload, EMPTY_CHOICES } from '@capi/shared/import-preview'
import { ExpectedChargesPanel } from './ExpectedChargesPanel'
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

const preview = (
  overrides: Partial<ImportPreviewDto> = {},
): ImportPreviewDto => ({
  ...pendingDetail.preview!,
  rows: [],
  missingExpected: [],
  ...overrides,
})

describe('ExpectedChargesPanel (#661)', () => {
  it('shows nothing without expected charges', () => {
    const { container } = render(
      <ExpectedChargesPanel
        preview={preview()}
        decisions={{}}
        onDecide={vi.fn()}
      />,
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('shows a new price with both amounts', () => {
    render(
      <ExpectedChargesPanel
        preview={preview({
          rows: [
            {
              ...previewRows[0],
              amountCents: -1349,
              manualMatch: charge('e1', -1099),
            },
          ],
        })}
        decisions={{}}
        onDecide={vi.fn()}
      />,
    )
    expect(screen.getByText('Streamfake')).toBeInTheDocument()
    expect(screen.getByText(/13,49/)).toBeInTheDocument()
    expect(screen.getByText(/10,99/)).toBeInTheDocument()
  })

  it('asks about a missing charge, kept by default', () => {
    const onDecide = vi.fn()
    render(
      <ExpectedChargesPanel
        preview={preview({ missingExpected: [charge('e2', -1099)] })}
        decisions={{}}
        onDecide={onDecide}
      />,
    )
    expect(screen.getByText(/résilié \?/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Plus tard/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    fireEvent.click(screen.getByRole('button', { name: /Résilier/ }))
    expect(onDecide).toHaveBeenCalledWith('e2', 'end')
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
