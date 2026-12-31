import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ModuleStateDto } from '#/api/types.gen'
import { recurringItem } from '#/components/subscriptions/test-fixtures'
import { ModulesProvider } from '#/lib/modules'
import { YearAheadPage } from './YearAheadPage'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  recurringControllerList: vi.fn(),
  envelopesControllerList: vi.fn(),
  envelopesControllerForAccount: vi.fn(),
  envelopesControllerCreate: vi.fn(),
  envelopesControllerMove: vi.fn(),
  envelopesControllerRemove: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params: _params,
    children,
    ...props
  }: {
    to: string
    params?: unknown
    children: ReactNode
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

const ok = (data: unknown) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const insurance = recurringItem({
  id: 'insurance',
  name: 'Assurance exemple',
  termMonths: 12,
  cadence: 'yearly',
  typicalAmountCents: 42_000,
  renewalDate: '2027-11-09',
})
const water = recurringItem({
  id: 'water',
  name: 'Eau exemple',
  termMonths: 3,
  cadence: 'quarterly',
  typicalAmountCents: 8_400,
  renewalDate: '2027-03-27',
})

function renderPage(modules: ModuleStateDto[] = [], month?: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ModulesProvider value={modules}>
        <YearAheadPage month={month} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z'), toFake: ['Date'] })
  api.categoriesControllerList.mockReturnValue(ok([]))
  api.recurringControllerList.mockReturnValue(ok([insurance, water]))
  api.envelopesControllerList.mockReturnValue(ok([]))
  api.accountsControllerList.mockReturnValue(
    ok([{ id: 'a-1', name: 'Courant', type: 'checking', archivedAt: null }]),
  )
  api.envelopesControllerForAccount.mockReturnValue(ok({ freeCents: 90_000 }))
  api.envelopesControllerCreate.mockReturnValue(ok({ id: 'e-1' }))
  api.envelopesControllerMove.mockReturnValue(ok({}))
  api.envelopesControllerRemove.mockReturnValue(ok(undefined))
})
afterEach(() => {
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('YearAheadPage', () => {
  it('shows the year, then the charges of the month tapped', async () => {
    renderPage()
    const grid = await screen.findByRole('list', { name: 'À payer par mois' })
    expect(within(grid).getAllByRole('button')).toHaveLength(12)
    expect(screen.getByText('à payer en 2027')).toBeInTheDocument()
    // The next month with a charge first.
    expect(screen.getByText('Eau exemple')).toBeInTheDocument()
    expect(screen.queryByText('Assurance exemple')).toBeNull()

    expect(
      screen.getByRole('button', { name: 'Février 2027 : rien' }),
    ).toBeDisabled()
    await userEvent.click(
      screen.getByRole('button', { name: /^Novembre 2027 : 420/ }),
    )
    expect(screen.getByText('Assurance exemple')).toBeInTheDocument()
    expect(screen.queryByText('Eau exemple')).toBeNull()
  })

  it('opens on the month a line of Abonnements led to (#1878)', async () => {
    renderPage([], '2027-11')
    expect(await screen.findByText('Assurance exemple')).toBeInTheDocument()
    expect(screen.queryByText('Eau exemple')).toBeNull()
  })

  it('creates the envelope only once confirmed, and undoes it', async () => {
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mettre de côté' }),
    )
    const panel = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(within(panel).getByLabelText('Montant')).toHaveValue('63'),
    )
    expect(api.envelopesControllerCreate).not.toHaveBeenCalled()
    await userEvent.click(
      within(panel).getByRole('button', { name: 'Mettre de côté' }),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(api.envelopesControllerCreate.mock.calls[0][0].body).toMatchObject({
      name: 'Grosses échéances',
      targetCents: 75_600,
      dueDate: '2027-12-31',
      start: [{ accountId: 'a-1', amountCents: 6_300 }],
    })
    toast.success.mock.calls[0][1].action.onClick()
    await waitFor(() =>
      expect(api.envelopesControllerRemove.mock.calls[0][0].path).toEqual({
        id: 'e-1',
      }),
    )
  })

  it('tops up the envelope that exists, and undoes only that', async () => {
    api.envelopesControllerList.mockReturnValue(
      ok([
        {
          id: 'e-9',
          name: 'Grosses échéances',
          archived: false,
          totalCents: 10_000,
        },
      ]),
    )
    renderPage()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mettre de côté' }),
    )
    const panel = await screen.findByRole('dialog')
    await waitFor(() =>
      expect(within(panel).getByLabelText('Montant')).toHaveValue('63'),
    )
    await userEvent.click(
      within(panel).getByRole('button', { name: 'Mettre de côté' }),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(api.envelopesControllerCreate).not.toHaveBeenCalled()
    toast.success.mock.calls[0][1].action.onClick()
    await waitFor(() =>
      expect(api.envelopesControllerMove).toHaveBeenCalledTimes(2),
    )
    const bodies = api.envelopesControllerMove.mock.calls.map((c) => c[0].body)
    expect(bodies).toEqual([
      expect.objectContaining({ fromEnvelopeId: null, toEnvelopeId: 'e-9' }),
      expect.objectContaining({ fromEnvelopeId: 'e-9', toEnvelopeId: null }),
    ])
    expect(api.envelopesControllerRemove).not.toHaveBeenCalled()
  })

  it('hides « Mettre de côté » while envelopes are off', async () => {
    renderPage([{ id: 'envelopes', enabled: false }] as ModuleStateDto[])
    await screen.findByRole('list', { name: 'À payer par mois' })
    expect(screen.queryByRole('button', { name: 'Mettre de côté' })).toBeNull()
    expect(api.envelopesControllerList).not.toHaveBeenCalled()
  })

  it('says so when no charge is followed', async () => {
    api.recurringControllerList.mockReturnValue(ok([]))
    renderPage()
    expect(
      await screen.findByText('Pas de grosse échéance'),
    ).toBeInTheDocument()
  })
})
