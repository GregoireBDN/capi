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
  it('writes the invested amount only where it changed (#1279)', () => {
    render(<SnapshotRows snapshots={snapshots} withContributions />)
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    // Newest first.
    expect(rows[0]).toHaveTextContent(/30 sept\. 2026.*Investi 950\s€/)
    expect(rows[1]).toHaveTextContent('31 août 2026')
    expect(rows[1]).not.toHaveTextContent('Investi')
    expect(rows[2]).toHaveTextContent(/31 juil\. 2026.*Investi 900\s€/)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('opens the value that was tapped', async () => {
    const onEdit = vi.fn()
    render(
      <SnapshotRows snapshots={snapshots} withContributions onEdit={onEdit} />,
    )
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Modifier la valeur du 31 août 2026',
      }),
    )
    expect(onEdit).toHaveBeenCalledWith(snapshots[1])
  })
})
