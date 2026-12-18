import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type {
  ImportPreviewDto,
  ImportPreviewRowDto,
  ManualExpenseMatchDto,
} from '#/api'
import { buildCommitPayload, EMPTY_CHOICES } from './commit-payload'
import { formatForeign, ManualMatchNote } from './manual-match'
import { FoundPayments, MissingPayments } from './PreviewSections'
import { pendingDetail, previewRows } from './test-fixtures'

// Synthetic data only (#1019).
const captured = (
  overrides: Partial<ManualExpenseMatchDto> = {},
): ManualExpenseMatchDto => ({
  id: 'c1',
  bookingDate: '2026-12-02',
  amountCents: -2000,
  rawLabel: 'Cafefake',
  categoryId: null,
  expected: null,
  reason: 'exact',
  captured: true,
  foreign: null,
  ...overrides,
})

const matchedRow = (match: ManualExpenseMatchDto): ImportPreviewRowDto => ({
  ...previewRows[0],
  amountCents: -2300,
  manualMatch: match,
})

describe('formatForeign', () => {
  it('reads the amount as typed, without a float', () => {
    expect(formatForeign({ amount: '-14.990', currency: 'USD' })).toBe(
      '14,99 USD',
    )
    expect(formatForeign({ amount: '-3.125', currency: 'GBP' })).toBe(
      '3,125 GBP',
    )
    expect(formatForeign({ amount: '7.5', currency: 'CHF' })).toBe('7,50 CHF')
  })
})

describe('ManualMatchNote (#1019)', () => {
  it('says why a close or foreign amount matched', () => {
    const { rerender } = render(
      <ManualMatchNote row={matchedRow(captured({ reason: 'close' }))} />,
    )
    expect(screen.getByText(/20,00 € noté/)).toBeInTheDocument()
    rerender(
      <ManualMatchNote
        row={matchedRow(
          captured({
            reason: 'foreign',
            amountCents: 0,
            foreign: { amount: '-14.990', currency: 'USD' },
          }),
        )}
      />,
    )
    expect(screen.getByText(/14,99 USD noté/)).toBeInTheDocument()
    // Without a handler, no button.
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('undoes and restores the match', () => {
    const onUnlink = vi.fn()
    const row = matchedRow(captured())
    const { rerender } = render(
      <ManualMatchNote row={row} unlinked={false} onUnlink={onUnlink} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Défaire' }))
    expect(onUnlink).toHaveBeenCalledWith(true)
    rerender(<ManualMatchNote row={row} unlinked onUnlink={onUnlink} />)
    expect(screen.getByText(/Importée seule/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Rétablir' }))
    expect(onUnlink).toHaveBeenLastCalledWith(false)
  })

  it('never offers to undo an expected charge', () => {
    render(
      <ManualMatchNote
        row={matchedRow(
          captured({
            reason: 'expected',
            expected: { recurringItemId: 'r1', name: 'X', on: '2026-12-02' },
          }),
        )}
        onUnlink={vi.fn()}
      />,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })
})

describe('undone matches (#1019)', () => {
  const row = matchedRow(captured())

  it('sends the rows kept apart, and a category picked for them', () => {
    const choices = {
      ...EMPTY_CHOICES,
      unlinked: { [row.lineNumber]: true },
    }
    expect(buildCommitPayload([row], choices)).toMatchObject({
      unlinkedRows: [row.index],
    })
    expect(buildCommitPayload([row], EMPTY_CHOICES)).not.toHaveProperty(
      'unlinkedRows',
    )
    expect(
      buildCommitPayload([row], {
        ...choices,
        categories: { [row.lineNumber]: row.categoryId! },
      }).categoryOverrides,
    ).toEqual([{ rowIndex: row.index, categoryId: row.categoryId }])
  })

  it('lists them with the captures missing from the statement', () => {
    const preview: ImportPreviewDto = {
      ...pendingDetail.preview!,
      rows: [row],
      unmatchedManual: [captured({ id: 'c2', rawLabel: 'Librairiefake' })],
    }
    render(
      <MissingPayments
        preview={preview}
        choices={{ ...EMPTY_CHOICES, unlinked: { [row.lineNumber]: true } }}
      />,
    )
    const section = screen.getByRole('region', { name: 'Pas dans le relevé' })
    expect(section).toHaveTextContent('Librairiefake')
    expect(section).toHaveTextContent('Refusé ?')
    expect(section).toHaveTextContent('Cafefake')
  })

  it('shows a found payment with its reason and a key to undo it', () => {
    const onUnlinkChange = vi.fn()
    const close = matchedRow(captured({ reason: 'close' }))
    const { rerender } = render(
      <FoundPayments
        rows={[close]}
        choices={EMPTY_CHOICES}
        onUnlinkChange={onUnlinkChange}
      />,
    )
    const section = screen.getByRole('region', {
      name: 'Notés sur ton téléphone',
    })
    expect(section).toHaveTextContent('20,00 € noté')
    fireEvent.click(screen.getByRole('button', { name: /Fake Bakery/ }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Pas le même paiement' }),
    )
    expect(onUnlinkChange).toHaveBeenCalledWith(close.lineNumber, true)
    rerender(
      <FoundPayments
        rows={[close]}
        choices={{ ...EMPTY_CHOICES, unlinked: { [close.lineNumber]: true } }}
        onUnlinkChange={onUnlinkChange}
      />,
    )
    expect(section).toHaveTextContent('Importé à part')
    fireEvent.click(screen.getByRole('button', { name: /Fake Bakery/ }))
    expect(
      screen.getByRole('button', { name: 'C’est le même paiement' }),
    ).toBeInTheDocument()
  })
})
