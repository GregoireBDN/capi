import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import { CaptureSheet } from './CaptureSheet'

/** Synthetic data only. */
const LINE: CaptureInboxLineDto = {
  id: 'l1',
  day: '2026-12-15',
  amountCents: -420,
  merchant: 'Café test',
  card: null,
  source: 'dictation',
  capturedAmount: null,
  capturedCurrency: null,
  categoryId: null,
  accountId: 'a1',
}

const category = (id: string, name: string): CategoryDto => ({
  id,
  slug: id,
  name,
  kind: 'expense',
  color: '#d97706',
  icon: null,
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const CATEGORIES = [
  category('food', 'Restaurants'),
  category('shop', 'Courses'),
]

function setup(line = LINE) {
  const handlers = { onClose: vi.fn(), onConfirm: vi.fn(), onDelete: vi.fn() }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaptureSheet
        line={line}
        categories={CATEGORIES}
        mostUsed={['food']}
        year="2026"
        busy={false}
        {...handlers}
      />
    </QueryClientProvider>,
  )
  return handlers
}

describe('CaptureSheet (#1017)', () => {
  it('waits for a category, then files it, with « Toujours » when asked', () => {
    const { onConfirm } = setup()
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('Café test')
    expect(
      within(dialog).getByRole('button', { name: 'Valider' }),
    ).toBeDisabled()
    fireEvent.click(within(dialog).getAllByText('Restaurants')[0])
    fireEvent.click(within(dialog).getByRole('switch'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))
    expect(onConfirm).toHaveBeenCalledWith({
      line: LINE,
      category: CATEGORIES[0],
      always: true,
    })
  })

  it('starts on the rule’s category, with no « Toujours »', () => {
    const { onConfirm } = setup({ ...LINE, categoryId: 'shop' })
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryByRole('switch')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))
    expect(onConfirm.mock.calls[0][0]).toMatchObject({ always: false })
  })

  it('deletes a wrong line', () => {
    const { onDelete } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(onDelete).toHaveBeenCalledWith(LINE)
  })
})
