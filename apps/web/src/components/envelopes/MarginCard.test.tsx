import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnvelopeDetailDto, EnvelopeEstimateDto } from '#/api/types.gen'
import { MarginCard } from './MarginCard'

const api = vi.hoisted(() => ({ envelopesControllerSetEstimate: vi.fn() }))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

type Itemised = EnvelopeDetailDto & { estimate: EnvelopeEstimateDto }

/** Two lines worth 1 000 €, with a margin in basis points. */
function envelope(marginBp: number | null): Itemised {
  const line = { icon: null, paidCents: 0, payments: [] }
  return {
    id: 'trip',
    estimate: {
      lines: [
        { ...line, id: 'a', label: 'Logement', amountCents: 70_000 },
        { ...line, id: 'b', label: 'Repas', amountCents: 30_000 },
      ],
      marginBp,
    },
  } as unknown as Itemised
}

function show(value: Itemised) {
  const client = new QueryClient()
  return render(
    <QueryClientProvider client={client}>
      <MarginCard envelope={value} />
    </QueryClientProvider>,
  )
}

const tap = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }))
const sent = () =>
  api.envelopesControllerSetEstimate.mock.calls.map(
    ([options]) => (options as { body: { marginBp: number | null } }).body,
  )

describe('MarginCard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    api.envelopesControllerSetEstimate.mockReset()
    api.envelopesControllerSetEstimate.mockResolvedValue({
      data: envelope(2_000),
      response: new Response(null, { status: 200 }),
    })
  })
  afterEach(() => vi.useRealTimers())

  it('shows a tap at once and saves once the taps stop', async () => {
    show(envelope(1_000))
    expect(screen.getByRole('status')).toHaveTextContent('10 %')
    tap('Plus 5 % de marge')
    tap('Plus 5 % de marge')
    expect(screen.getByRole('status')).toHaveTextContent('20 %')
    // What it adds, and the target it makes.
    expect(screen.getByText(/^200.€ de marge$/)).toBeInTheDocument()
    expect(screen.getByText(/^1.200.€$/)).toBeInTheDocument()
    expect(sent()).toEqual([])
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(sent()).toHaveLength(1)
    expect(sent()[0].marginBp).toBe(2_000)
    expect(sent()[0]).toMatchObject({
      lines: [{ id: 'a' }, { id: 'b' }],
    })
  })

  it('sends no margin at 0 % and stops there', async () => {
    show(envelope(500))
    tap('Moins 5 % de marge')
    expect(
      screen.getByRole('button', { name: 'Moins 5 % de marge' }),
    ).toBeDisabled()
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(sent()[0].marginBp).toBeNull()
  })

  it('stops at 50 %', () => {
    show(envelope(5_000))
    expect(
      screen.getByRole('button', { name: 'Plus 5 % de marge' }),
    ).toBeDisabled()
  })

  it('saves what was tapped when the page is left before the wait ends', async () => {
    const { unmount } = show(envelope(null))
    tap('Plus 5 % de marge')
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(sent()).toHaveLength(1)
    expect(sent()[0].marginBp).toBe(500)
  })
})
