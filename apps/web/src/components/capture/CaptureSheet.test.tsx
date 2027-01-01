import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type {
  AccountDto,
  CaptureInboxLineDto,
  CategoryDto,
} from '#/api/types.gen'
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
  newCard: false,
  doubt: null,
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

const account = (id: string, name: string) =>
  ({ id, name, type: 'checking', archivedAt: null }) as AccountDto

const ACCOUNTS = [account('a1', 'Courant'), account('a2', 'Joint')]

function setup(line = LINE) {
  const handlers = { onClose: vi.fn(), onConfirm: vi.fn(), onDelete: vi.fn() }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaptureSheet
        line={line}
        categories={CATEGORIES}
        accounts={ACCOUNTS}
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
    // Nothing to file yet: « Supprimer » alone at the foot (#1555).
    expect(within(dialog).queryByRole('button', { name: 'Valider' })).toBeNull()
    expect(within(dialog).queryByRole('switch')).toBeNull()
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

  it('asks a new card’s account in one tap and sends it with the filing', () => {
    const { onConfirm } = setup({
      ...LINE,
      source: 'apple_pay',
      card: 'Visa test',
      newCard: true,
    })
    const dialog = screen.getByRole('dialog')
    const choice = within(dialog).getByRole('radiogroup', {
      name: 'Compte de la carte Visa test',
    })
    // The default account is picked to start with.
    expect(within(choice).getByRole('radio', { name: 'Courant' })).toBeChecked()
    fireEvent.click(within(choice).getByRole('radio', { name: 'Joint' }))
    fireEvent.click(within(dialog).getAllByText('Restaurants')[0])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Valider' }))
    expect(onConfirm.mock.calls[0][0]).toMatchObject({ accountId: 'a2' })
  })

  it('does not ask for a card already placed', () => {
    const { onConfirm } = setup({
      ...LINE,
      card: 'Visa test',
      categoryId: 'shop',
    })
    expect(
      screen.queryByRole('radiogroup', { name: /Compte de la carte/ }),
    ).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }))
    expect(onConfirm.mock.calls[0][0]).not.toHaveProperty('accountId')
  })
})
