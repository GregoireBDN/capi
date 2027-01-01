import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { ReservesPage } from './ReservesPage'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  envelopesControllerList: vi.fn(),
  envelopesControllerCreate: vi.fn(),
  envelopesControllerOffers: vi.fn(),
  reservesControllerPlan: vi.fn(),
  reservesControllerSetAllocation: vi.fn(),
  reservesControllerSetCushion: vi.fn(),
  reservesControllerSetOrder: vi.fn(),
}))
const saveTarget = vi.hoisted(() => vi.fn())
const navigate = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
)
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
vi.mock('#/components/savings', () => ({
  saveTarget,
  afterSavingsChanged: () => Promise.resolve(),
}))
vi.mock('#/components/app-shell', async (original) => ({
  ...(await original<object>()),
  PageHeader: ({ actions = [] }: { actions?: { label: string }[] }) => (
    <p>Actions : {actions.map((action) => action.label).join(', ')}</p>
  ),
  menuPageLead: () => ({}),
  useRegisterPageAction: () => undefined,
}))
// « À ranger » and the creation have their own data.
vi.mock('#/components/envelopes', async (original) => ({
  ...(await original<object>()),
  OffersCard: () => <h2>À ranger</h2>,
  CreateEnvelopeSheet: () => null,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: () => null,
  useNavigate: () => navigate,
}))

const ok = (data: unknown) =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })
const failed = () =>
  Promise.resolve({
    error: { message: 'non' },
    response: new Response(null, { status: 500 }),
  })

function reserve(id: string, values: Partial<ReserveDto> = {}): ReserveDto {
  return {
    envelopeId: id,
    name: id,
    icon: null,
    color: null,
    rank: 1,
    totalCents: 100_00,
    monthlyCents: null,
    shareIsOwn: false,
    plannedCents: 50_00,
    targetCents: 1_000_00,
    dueDate: null,
    remainingCents: 900_00,
    monthsToFull: 9,
    fullMonth: '2027-09',
    late: false,
    ...values,
  }
}

const trip = reserve('Voyage')
const car = reserve('Voiture', { shareIsOwn: true, plannedCents: 80_00 })
const loose = reserve('Divers', { targetCents: null, plannedCents: 0 })

function planOf(reserves: ReserveDto[]): ReservesDto {
  return {
    currentMonth: '2026-12',
    monthlyCents: 600_00,
    monthlyIsTarget: true,
    monthlySource: 'target',
    lastMoved: { month: '2026-11', movedCents: 450_00 },
    averageExpenseCents: 2_000_00,
    cushionEnvelopeId: null,
    reserves,
  } as unknown as ReservesDto
}

async function renderPage() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ReservesPage />
    </QueryClientProvider>,
  )
  await screen.findByRole('list', { name: 'Réserves' })
}

const names = () =>
  within(screen.getByRole('list', { name: 'Réserves' }))
    .getAllByRole('button', { name: /Régler$|^Déplacer / })
    .map((row) =>
      row
        .getAttribute('aria-label')!
        .split(',')[0]
        .replace(/^Déplacer /, ''),
    )

beforeEach(() => {
  vi.clearAllMocks()
  api.reservesControllerPlan.mockImplementation(() =>
    ok(planOf([trip, car, loose])),
  )
  api.reservesControllerSetAllocation.mockImplementation(() =>
    ok(planOf([trip, car, loose])),
  )
  api.reservesControllerSetCushion.mockImplementation(() =>
    ok(planOf([trip, car, loose])),
  )
  saveTarget.mockResolvedValue({})
})

describe('the order, on the page (#1274)', () => {
  it('moves a reserve with the arrow keys, shown at once, said and saved', async () => {
    const user = userEvent.setup()
    api.reservesControllerSetOrder.mockImplementation(() =>
      ok(planOf([car, trip, loose])),
    )
    await renderPage()
    expect(screen.queryByText(/Ordre/)).toBeNull()

    // No grip: the key by the title starts putting them in order.
    expect(screen.queryByRole('button', { name: /^Déplacer/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Changer l’ordre' }))
    const handle = screen.getByRole('button', { name: /^Déplacer Voyage/ })
    handle.focus()
    await user.keyboard('{ArrowDown}')

    expect(names()).toEqual(['Voiture', 'Voyage', 'Divers'])
    expect(screen.getByText('Voyage : position 2 sur 2')).toBeTruthy()
    expect(document.activeElement).toBe(handle)
    await waitFor(() =>
      expect(api.reservesControllerSetOrder).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { envelopeIds: ['Voiture', 'Voyage'] },
        }),
      ),
    )
    // The last place with a target: no further.
    await user.keyboard('{ArrowDown}')
    expect(api.reservesControllerSetOrder).toHaveBeenCalledTimes(1)
  })

  it('puts « À ranger » above the reserves, as the app does', async () => {
    await renderPage()
    const titles = screen
      .getAllByRole('heading', { level: 2 })
      .map((title) => title.textContent)
    expect(titles.indexOf('À ranger')).toBeGreaterThanOrEqual(0)
    expect(titles.indexOf('À ranger')).toBeLessThan(titles.indexOf('Réserves'))
  })

  it('never moves a reserve without a target', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Changer l’ordre' }))
    expect(
      screen.queryByRole('button', { name: /^Déplacer Divers/ }),
    ).toBeNull()
  })

  it('puts the saved order back when it could not be saved', async () => {
    const user = userEvent.setup()
    api.reservesControllerSetOrder.mockImplementation(failed)
    await renderPage()
    await user.click(screen.getByRole('button', { name: 'Changer l’ordre' }))
    screen.getByRole('button', { name: /^Déplacer Voyage/ }).focus()
    await user.keyboard('{ArrowDown}')
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    await waitFor(() =>
      expect(names()).toEqual(['Voyage', 'Voiture', 'Divers']),
    )
  })
})

describe('« Chaque mois », one panel (#1274)', () => {
  it('sets a part from the month, then keeps the amount being typed', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Chaque mois/ }))
    const month = screen.getByLabelText('Mis de côté chaque mois')
    await user.clear(month)
    await user.type(month, '650')

    const parts = screen.getByRole('list', { name: 'Part de chaque réserve' })
    await user.click(within(parts).getByRole('button', { name: /Voyage/ }))
    const part = screen.getByLabelText('Ce que Voyage reçoit chaque mois')
    await user.clear(part)
    await user.type(part, '60')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(api.reservesControllerSetAllocation).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { envelopeId: 'Voyage', monthlyCents: 60_00 },
      }),
    )

    await screen.findByRole('list', { name: 'Part de chaque réserve' })
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(saveTarget).toHaveBeenCalledWith(650_00)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('goes back to last month’s amount', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Chaque mois/ }))
    await user.click(
      screen.getByRole('button', { name: /^Reprendre le mois dernier.: / }),
    )
    expect(saveTarget).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(saveTarget).toHaveBeenCalledWith(null)
  })

  it('opens on a reserve’s part from its card, « Automatique » and the envelope a tap away', async () => {
    const user = userEvent.setup()
    await renderPage()
    await user.click(screen.getByRole('button', { name: /^Voiture,/ }))
    await user.click(screen.getByRole('button', { name: 'Voir l’enveloppe' }))
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({ params: { envelopeId: 'Voiture' } }),
    )
    await user.click(screen.getByRole('button', { name: 'Automatique' }))
    expect(api.reservesControllerSetAllocation).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { envelopeId: 'Voiture', monthlyCents: null },
      }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
