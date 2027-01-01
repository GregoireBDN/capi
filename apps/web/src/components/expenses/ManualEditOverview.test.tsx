import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ManualEditOverview } from './ManualEditOverview'

const shown = {
  name: 'Marché du dimanche',
  amount: { text: '− 23,85 €', invalid: false },
  category: { icon: 'shopping-cart' as const, color: '#eb6834' },
  categoryText: 'Courses',
  split: false,
  date: '2026-12-29',
  account: { name: 'Compte courant', type: 'checking' as const },
}

it('names the operation, and opens its amount, category and day (#1917)', async () => {
  const onOpen = vi.fn()
  render(<ManualEditOverview {...shown} bank={false} onOpen={onOpen} />)
  expect(screen.getByText('Marché du dimanche')).toBeInTheDocument()
  for (const name of [/^Montant/, /^Catégorie/, /^Jour/, /^Compte/])
    await userEvent.click(screen.getByRole('button', { name }))
  expect(onOpen.mock.calls.flat()).toEqual([
    'amount',
    'category',
    'details',
    'details',
  ])
})

it('opens only the category of a bank row (#1917)', () => {
  render(<ManualEditOverview {...shown} bank onOpen={vi.fn()} />)
  expect(screen.getByText('− 23,85 €')).toBeInTheDocument()
  expect(screen.getAllByRole('button')).toHaveLength(1)
})
