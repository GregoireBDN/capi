import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DeclinedPile } from './DeclinedPile'

/** Synthetic data only. */
const line = (id: string, merchant: string) => ({
  id,
  day: '2026-12-15',
  amountCents: -2_490,
  merchant,
  card: null,
  source: 'apple_pay' as const,
  capturedAmount: null,
  capturedCurrency: null,
  categoryId: null,
  accountId: 'a1',
  newCard: false,
  doubt: 'paid_again' as const,
})

function setup(busy = false) {
  const onKeep = vi.fn()
  const onDelete = vi.fn()
  const lines = [line('l1', 'Librairie test'), line('l2', 'Café test')]
  render(
    <DeclinedPile
      lines={lines}
      year="2026"
      busy={busy}
      onKeep={onKeep}
      onDelete={onDelete}
    />,
  )
  return { onKeep, onDelete, lines }
}

describe('DeclinedPile (#1865)', () => {
  it('asks about one payment at a time, and says why', () => {
    setup()
    const section = screen.getByRole('region', { name: 'Peut-être refusés' })
    expect(section).toHaveTextContent('Librairie test')
    expect(section).toHaveTextContent('15 déc. · Repayé juste après')
    expect(section).not.toHaveTextContent('Café test')
  })

  it('keeps or deletes it', () => {
    const { onKeep, onDelete, lines } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Garder' }))
    expect(onKeep).toHaveBeenCalledWith(lines[0])
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(onDelete).toHaveBeenCalledWith(lines[0])
  })

  it('takes one answer at a time', () => {
    setup(true)
    expect(screen.getByRole('button', { name: 'Garder' })).toBeDisabled()
  })
})
