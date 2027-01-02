import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountDto, AccountInterestDto } from '#/api/types.gen'
import { SavingsInterest } from './SavingsInterest'

const api = vi.hoisted(() => ({
  interestControllerInterest: vi.fn(),
  interestControllerSetRate: vi.fn(),
  interestControllerRemoveRate: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))

/** Synthetic data only. */
const ID = 'b0000000-0000-4000-8000-000000002001'
const TODAY = '2026-06-20'

const ACCOUNT = {
  id: ID,
  name: 'Livret test',
  type: 'savings',
  balanceCents: 1_000_000,
} as AccountDto

const NONE: AccountInterestDto = {
  year: 2026,
  currentBps: null,
  rates: [],
  earnedCents: 0,
  upcomingCents: 0,
  totalCents: 0,
  paidOn: '2026-12-31',
}
const RATED: AccountInterestDto = {
  ...NONE,
  currentBps: 200,
  rates: [{ effectiveFrom: '2026-01-01', bps: 200 }],
  earnedCents: 9_167,
  upcomingCents: 10_833,
  totalCents: 20_000,
}

const ok = <T,>(data: T) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

function renderSection(
  interest: AccountInterestDto,
  account: Partial<AccountDto> = {},
  writable = true,
) {
  api.interestControllerInterest.mockImplementation(() => ok(interest))
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <SavingsInterest
        account={{ ...ACCOUNT, ...account }}
        writable={writable}
        today={TODAY}
      />
    </QueryClientProvider>,
  )
}

describe('SavingsInterest', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`))
    for (const fn of Object.values(api)) fn.mockReset()
    api.interestControllerSetRate.mockImplementation(() => ok(RATED))
    api.interestControllerRemoveRate.mockImplementation(() => ok(NONE))
  })
  afterEach(() => vi.useRealTimers())

  it('shows what the year brings, earned and to come', async () => {
    renderSection(RATED)
    expect(await screen.findByText('le 31 décembre')).toBeInTheDocument()
    expect(screen.getByText(/^\+200\s€$/)).toBeInTheDocument()
    expect(screen.getAllByText(/92\s€ gagnés/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/108\s€ à venir/).length).toBeGreaterThan(0)
  })

  it('asks for the first rate, from 1 January', async () => {
    const user = userEvent.setup()
    renderSection(NONE)
    await user.click(
      await screen.findByRole('button', { name: 'Ajouter le taux' }),
    )
    const panel = await screen.findByRole('dialog')
    await user.type(
      within(panel).getByLabelText('Taux par an, en pour cent'),
      '1,7',
    )
    expect(within(panel).getByText(/^\+170\s€$/)).toBeInTheDocument()
    await user.click(within(panel).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() =>
      expect(api.interestControllerSetRate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: ID, date: '2026-01-01' },
          body: { bps: 170 },
        }),
      ),
    )
  })

  it('deletes the only rate, opened from the list, after a question', async () => {
    const user = userEvent.setup()
    renderSection(RATED)
    await user.click(
      await screen.findByRole('button', { name: /^Changer le taux/ }),
    )
    const panel = await screen.findByRole('dialog')
    expect(
      within(panel).queryByRole('button', { name: 'Supprimer' }),
    ).not.toBeInTheDocument()
    await user.click(
      within(panel).getByRole('button', { name: /Depuis le 1er janv/ }),
    )
    await user.click(within(panel).getByRole('button', { name: 'Supprimer' }))
    const question = await screen.findByRole('dialog', { name: /Supprimer/ })
    await user.click(
      within(question).getByRole('button', { name: 'Supprimer' }),
    )
    await waitFor(() =>
      expect(api.interestControllerRemoveRate).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: ID, date: '2026-01-01' } }),
      ),
    )
  })

  it.each([
    ['another type', { type: 'checking' as const }, true],
    ['an archived account', {}, false],
  ])('shows nothing on %s', (_, account, writable) => {
    renderSection(RATED, account, writable)
    expect(screen.queryByText('Intérêts')).not.toBeInTheDocument()
    expect(api.interestControllerInterest).not.toHaveBeenCalled()
  })
})
