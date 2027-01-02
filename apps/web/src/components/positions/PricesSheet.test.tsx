import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PositionLineDto } from '#/api/types.gen'
import { PricesSheet } from './PricesSheet'

const queries = vi.hoisted(() => ({
  afterPositionsChanged: vi.fn(() => Promise.resolve()),
  setPrices: vi.fn(),
  lines: [] as unknown[],
}))
vi.mock('./queries', () => ({
  ...queries,
  positionsQuery: (id: string) => ({
    queryKey: ['positions', id],
    queryFn: () => Promise.resolve({ lines: queries.lines }),
  }),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** Synthetic data only. */
const title = (
  isin: string,
  name: string,
  priceSource: PositionLineDto['priceSource'] | null,
) =>
  ({
    isin,
    name,
    priceSource,
    priceEur: priceSource && '100.5',
    priceDay: priceSource && '2026-10-30',
  }) as PositionLineDto
const WORLD = title('ZZ00MSCIWD03', 'ETF Monde', 'manual')
const EMERGING = title('ZZ00EMMKT008', 'ETF Émergents', 'provider')
const EUROPE = title('ZZ00EURST600', 'ETF Europe', null)

function show() {
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PricesSheet accountId="a1" open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  )
  return onOpenChange
}
const key = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  queries.lines = [WORLD, EMERGING, EUROPE]
  queries.setPrices.mockReset().mockResolvedValue(undefined)
})

describe('PricesSheet (#1990)', () => {
  it('asks for one title after the other, and saves the prices typed', async () => {
    const user = userEvent.setup()
    const onOpenChange = show()
    await user.type(
      await screen.findByLabelText('Prix de ETF Monde aujourd’hui'),
      '495,20',
    )
    await user.click(key('Suivant'))
    // « ETF Émergents » has a price that comes by itself: not asked.
    await user.type(
      await screen.findByLabelText('Prix de ETF Europe aujourd’hui'),
      '12,3456',
    )
    await user.click(key('Enregistrer'))
    await waitFor(() =>
      expect(queries.setPrices).toHaveBeenCalledWith('a1', {
        prices: [
          { isin: WORLD.isin, priceEur: '495.2' },
          { isin: EUROPE.isin, priceEur: '12.3456' },
        ],
      }),
    )
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('leaves a title passed over as it was, and refuses what is no price', async () => {
    const user = userEvent.setup()
    show()
    await screen.findByLabelText('Prix de ETF Monde aujourd’hui')
    await user.click(key('Suivant'))
    const europe = await screen.findByLabelText(
      'Prix de ETF Europe aujourd’hui',
    )
    expect(key('Enregistrer')).toBeDisabled()
    await user.type(europe, '1,2,3')
    expect(screen.getByText('Prix invalide (ex. 498,32)')).toBeInTheDocument()
    expect(key('Enregistrer')).toBeDisabled()
    await user.clear(europe)
    await user.type(europe, '30')
    await user.click(key('Enregistrer'))
    await waitFor(() =>
      expect(queries.setPrices).toHaveBeenCalledWith('a1', {
        prices: [{ isin: EUROPE.isin, priceEur: '30' }],
      }),
    )
  })
})
