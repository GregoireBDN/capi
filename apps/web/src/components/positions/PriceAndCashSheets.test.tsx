import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PositionLineDto } from '#/api/types.gen'
import { CashSheet, PriceSheet } from './PriceAndCashSheets'

const queries = vi.hoisted(() => ({
  afterPositionsChanged: vi.fn(() => Promise.resolve()),
  setCash: vi.fn(),
  setPrice: vi.fn(),
}))
vi.mock('./queries', () => queries)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Synthetic data only. */
const LINE = {
  isin: 'ZZ0000000016',
  name: 'Fonds test',
  ticker: 'TEST',
  priceEur: '498.321234',
  priceDay: '2026-10-30',
  valueCents: 4_000_00,
} as PositionLineDto
const TODAY = '2026-11-06'

function show(panel: ReactNode) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      {panel}
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  queries.setCash.mockReset().mockResolvedValue({ cashCents: 0 })
  queries.setPrice.mockReset().mockResolvedValue(undefined)
})

describe('PriceSheet', () => {
  it('keeps every decimal of the price, as exact text', async () => {
    const user = userEvent.setup()
    show(
      <PriceSheet
        open
        onOpenChange={vi.fn()}
        line={LINE}
        color="var(--chart-1)"
        today={TODAY}
      />,
    )
    const price = screen.getByLabelText('Cours d’une part')
    expect(price).toHaveValue('498,321234')
    expect(
      screen.getByRole('button', { name: 'Jour Aujourd’hui' }),
    ).toBeInTheDocument()
    // The card says the price known before.
    expect(screen.getByText('Le 30 oct.').parentElement).toHaveTextContent(
      '498,32',
    )

    await user.clear(price)
    await user.type(price, '0,100000000001')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(queries.setPrice).toHaveBeenCalledWith(
        LINE.isin,
        TODAY,
        '0.100000000001',
      ),
    )
  })

  it.each(['0', 'abc', '1,2,3'])('refuses « %s »', async (typed) => {
    const user = userEvent.setup()
    show(
      <PriceSheet
        open
        onOpenChange={vi.fn()}
        line={LINE}
        color="var(--chart-1)"
        today={TODAY}
      />,
    )
    const price = screen.getByLabelText('Cours d’une part')
    await user.clear(price)
    await user.type(price, typed)
    expect(screen.getByText('Cours invalide (ex. 498,32)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
  })
})

describe('CashSheet', () => {
  it('saves cents, dated today without a day to choose', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    show(
      <CashSheet
        open
        onOpenChange={onOpenChange}
        account={{ id: 'a1', name: 'PEA test', type: 'brokerage' }}
        cashCents={12_34}
        lines={[LINE]}
      />,
    )
    expect(screen.queryByRole('button', { name: /^Jour/ })).toBeNull()
    expect(screen.getByText('Déjà placé').parentElement).toHaveTextContent(
      /4.000/,
    )
    const cash = screen.getByLabelText('Pas investi aujourd’hui')
    expect(cash).toHaveValue('12,34')
    await user.clear(cash)
    // An empty field is not zero.
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await user.type(cash, '0,29')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(queries.setCash).toHaveBeenCalledWith('a1', 29))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })
})
