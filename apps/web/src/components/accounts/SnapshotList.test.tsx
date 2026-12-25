import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { SnapshotDto } from '#/api/types.gen'
import { SnapshotRows } from './SnapshotList'

const snapshot = (date: string, contributionsCents: number | null) =>
  ({
    id: date,
    date,
    valueCents: 100_000,
    contributionsCents,
    note: null,
    source: 'typed',
  }) as unknown as SnapshotDto

const snapshots = [
  snapshot('2026-07-31', 90_000),
  snapshot('2026-08-31', 90_000),
  snapshot('2026-09-30', 95_000),
]

describe('SnapshotRows', () => {
  it('shows a date and an amount per row, a sheet for a statement (#1340)', () => {
    render(
      <SnapshotRows
        snapshots={snapshots}
        statements={new Map([['2026-09-30', '3 lignes']])}
      />,
    )
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    // Newest first.
    expect(rows[0]).toHaveTextContent('30 sept. 2026')
    expect(within(rows[0]).getByRole('img', { name: 'Relevé' })).toBeVisible()
    expect(rows[1]).toHaveTextContent('31 août 2026')
    expect(within(rows[1]).queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('list')).not.toHaveTextContent('Investi')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('opens the value that was tapped', async () => {
    const onEdit = vi.fn()
    render(
      <SnapshotRows snapshots={snapshots} onEdit={onEdit} />,
    )
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Modifier la valeur du 31 août 2026',
      }),
    )
    expect(onEdit).toHaveBeenCalledWith(snapshots[1])
  })
})
