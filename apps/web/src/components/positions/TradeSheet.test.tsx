import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PositionLineDto } from '#/api/types.gen'
import { TradeSheet } from './TradeSheet'

const queries = vi.hoisted(() => ({
  afterPositionsChanged: vi.fn(() => Promise.resolve()),
  tradeLine: vi.fn(),
}))
vi.mock('./queries', () => queries)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Synthetic data only. */
const LINE = {
  isin: 'ZZ0000000016',
  name: 'Fonds test',
  ticker: 'TEST',
  quantity: '12',
  priceEur: '30.5',
} as PositionLineDto

function show(on: 'buy' | 'sell') {
  const onClose = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TradeSheet
        accountId="pea"
        panel={{ on, line: LINE }}
        onClose={onClose}
      />
    </QueryClientProvider>,
  )
  return onClose
}

const save = () => screen.getByRole('button', { name: 'Enregistrer' })

beforeEach(() => {
  queries.tradeLine.mockReset().mockResolvedValue(undefined)
})

describe('TradeSheet (#1956)', () => {
  it('says what there is after, and sends what was bought', async () => {
    const user = userEvent.setup()
    const onClose = show('buy')
    expect(save()).toBeDisabled()
    await user.type(screen.getByLabelText('Quantité'), '2,5')
    const price = screen.getByLabelText('Payé par titre')
    expect(price).toHaveValue('30,50')
    await user.clear(price)
    await user.type(price, '31')
    expect(screen.getByText('Tu en auras 14,5')).toBeInTheDocument()
    await user.click(save())
    await waitFor(() =>
      expect(queries.tradeLine).toHaveBeenCalledWith('pea', LINE.isin, {
        side: 'buy',
        quantity: '2.5',
        unitPriceEur: '31',
      }),
    )
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })

  it('refuses to sell more than there are', async () => {
    const user = userEvent.setup()
    show('sell')
    const quantity = screen.getByLabelText('Quantité')
    await user.type(quantity, '13')
    expect(screen.getByText('C’est plus que ce que tu as')).toBeInTheDocument()
    expect(save()).toBeDisabled()
    await user.type(quantity, '{Backspace}2')
    expect(screen.getByText('Il ne t’en restera plus')).toBeInTheDocument()
    expect(save()).toBeEnabled()
  })
})
