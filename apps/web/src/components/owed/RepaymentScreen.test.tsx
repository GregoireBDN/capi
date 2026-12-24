import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RepaymentOptionsDto, TransactionDto } from '#/api/types.gen'
import { repaymentOptionsQuery } from './queries'
import { RepaymentScreen } from './RepaymentScreen'
import { NO_REPAYMENT_CHANGE } from '@capi/shared/transaction-draft'

const onChange = vi.fn()
const onDone = vi.fn()
const item = {
  id: 't1',
  amountCents: -4500,
  category: { name: 'Divers', icon: null, color: null },
  repayments: [
    { id: 'p1', receivableId: 'r9', contactName: 'Camille', amountCents: 500 },
  ],
} as unknown as TransactionDto
const options = {
  direction: 'i_owe',
  splitId: null,
  contactId: 'sam',
  contacts: [
    { id: 'sam', name: 'Sam', owedCents: 6000, matched: true },
    { id: 'cam', name: 'Camille', owedCents: 49200, matched: false },
  ],
  availableCents: 4000,
  items: [
    {
      id: 'r1',
      label: 'Concert',
      bookingDate: '2026-12-10',
      leftCents: 3000,
      category: null,
    },
    {
      id: 'r2',
      label: 'Sport',
      bookingDate: '2026-12-05',
      leftCents: 1500,
      category: null,
    },
  ],
  suggestion: [{ receivableId: 'r1', amountCents: 3000 }],
  expected: [],
  advances: [],
} as unknown as RepaymentOptionsDto

const key = () => screen.getByRole('button', { name: /remboursés?$|de trop/ })
const plain = (text: string | null) => (text ?? '').replace(/\s/gu, ' ')

describe('RepaymentScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false } },
    })
    client.setQueryData(repaymentOptionsQuery('t1', null).queryKey, options)
    render(
      <QueryClientProvider client={client}>
        <RepaymentScreen
          item={item}
          draft={NO_REPAYMENT_CHANGE}
          onChange={onChange}
          onDone={onDone}
        />
      </QueryClientProvider>,
    )
  })

  it('opens the matching person, the suggestion ticked, and marks it', () => {
    expect(
      screen.getByRole('button', { name: /Sam/, expanded: true }),
    ).toBeTruthy()
    expect(plain(key().textContent)).toBe('Marquer 30 € remboursés')
    fireEvent.click(key())
    expect(onChange.mock.lastCall?.[0].link.items).toMatchObject([
      { receivableId: 'r1', amountCents: 3000, contactName: 'Sam' },
    ])
    expect(onDone).toHaveBeenCalled()
  })

  it('refuses more than the transfer, and takes a part of an item', () => {
    fireEvent.click(screen.getByRole('checkbox', { name: /Sport/ }))
    expect(plain(key().textContent)).toBe('5 € de trop')
    expect(key()).toHaveProperty('disabled', true)
    fireEvent.click(
      screen.getByRole('button', { name: 'Changer le montant pour Sport' }),
    )
    fireEvent.change(screen.getByLabelText('Montant pour Sport'), {
      target: { value: '10' },
    })
    expect(plain(key().textContent)).toBe('Marquer 40 € remboursés')
  })

  it('takes off what it already repays, in the draft only', () => {
    fireEvent.click(screen.getByRole('button', { name: /^Retirer/ }))
    expect(onChange).toHaveBeenCalledWith({
      ...NO_REPAYMENT_CHANGE,
      unlink: ['p1'],
    })
    expect(onDone).not.toHaveBeenCalled()
  })
})
