import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CaptureInboxLineDto, CategoryDto } from '#/api/types.gen'
import { CaptureLine } from './CaptureLine'

/** Synthetic data only. */
const LINE: CaptureInboxLineDto = {
  id: 'l1',
  day: '2026-12-15',
  amountCents: -2_385,
  merchant: 'Épicerie test',
  card: 'Carte test',
  source: 'apple_pay',
  capturedAmount: null,
  capturedCurrency: null,
  categoryId: 'groceries',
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

const DISCS = [
  category('groceries', 'Courses'),
  category('food', 'Restaurants'),
]

function setup(line = LINE, chosen: CategoryDto | null = DISCS[0]) {
  const handlers = {
    onChoose: vi.fn(),
    onConfirm: vi.fn(),
    onMore: vi.fn(),
    onDelete: vi.fn(),
  }
  render(
    <ul>
      <CaptureLine
        line={line}
        discs={DISCS}
        chosen={chosen}
        year="2026"
        busy={false}
        {...handlers}
      />
    </ul>,
  )
  return handlers
}

describe('CaptureLine (#1017)', () => {
  it('shows the merchant, day, card and amount', () => {
    setup()
    const item = screen.getByRole('listitem', { name: 'Épicerie test' })
    expect(item).toHaveTextContent('15 déc. · Carte test')
    expect(item.textContent.replace(/\s/g, ' ')).toContain('23,85 €')
    expect(within(item).getByRole('img', { name: 'Apple Pay' })).toBeTruthy()
  })

  it('picks a category, then « Valider » files it', () => {
    const { onChoose, onConfirm } = setup()
    const group = screen.getByRole('group', {
      name: 'Catégorie de Épicerie test',
    })
    expect(
      within(group).getByRole('button', { name: 'Courses' }),
    ).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(group).getByRole('button', { name: 'Restaurants' }))
    expect(onChoose.mock.calls[0][0].id).toBe('food')
    expect(onConfirm).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Valider' }))
    expect(onConfirm.mock.calls[0][0].id).toBe('groceries')
  })

  it('cannot validate before a category is picked', () => {
    setup({ ...LINE, categoryId: null }, null)
    expect(screen.getByText('Choisir une catégorie')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
  })

  it('opens every category and deletes a wrong line', () => {
    const { onMore, onDelete } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Autre catégorie' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Supprimer Épicerie test' }),
    )
    expect(onMore).toHaveBeenCalledOnce()
    expect(onDelete).toHaveBeenCalledOnce()
  })

  it('writes a foreign capture as typed', () => {
    setup({
      ...LINE,
      amountCents: 0,
      capturedAmount: '-18.990',
      capturedCurrency: 'USD',
    })
    expect(
      screen.getByRole('listitem').textContent.replace(/\s/g, ' '),
    ).toContain('−18,99 USD')
  })
})
