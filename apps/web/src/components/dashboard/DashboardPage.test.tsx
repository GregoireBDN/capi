import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  CoverageDto,
  DashboardWidgetDto,
  DashboardAccountDto,
  DashboardOverviewDto,
  MonthReviewDto,
  RecurringItemDto,
} from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'
import { DashboardPage } from './DashboardPage'

const api = vi.hoisted(() => ({
  dashboardControllerOverview: vi.fn(),
  dashboardControllerReview: vi.fn(),
  forecastControllerForecast: vi.fn(),
  budgetsControllerEnvelopes: vi.fn(),
  coverageControllerCoverage: vi.fn(),
  recurringControllerList: vi.fn(),
  todosControllerTodos: vi.fn(),
  dashboardLayoutControllerGet: vi.fn(),
  dashboardLayoutControllerReplace: vi.fn(),
  dashboardLayoutControllerReset: vi.fn(),
  dashboardControllerHistory: vi.fn(),
  owedControllerSummary: vi.fn(),
  envelopesControllerList: vi.fn(),
  investmentsControllerSummary: vi.fn(),
  accountsControllerList: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
)
vi.mock('sonner', () => ({ toast }))

vi.mock('#/api', () => api)
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({
    to,
    params,
    search,
    children,
    ...props
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, string | boolean>
    children: ReactNode
  }) => {
    const path = Object.entries(params ?? {}).reduce(
      (url, [key, value]) => url.replace(`$${key}`, value),
      to,
    )
    const query = search
      ? new URLSearchParams(
          Object.entries(search).map(([key, value]) => [key, String(value)]),
        ).toString()
      : ''
    return (
      <a href={query ? `${path}?${query}` : path} {...props}>
        {children}
      </a>
    )
  },
}))

/** Testing Library collapses the narrow no-break spaces `Intl` emits. */
const euros = (cents: number) => formatWholeEuros(cents).replace(/\s/g, ' ')

/** Synthetic data only. */
const checking: DashboardAccountDto = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Compte test',
  type: 'checking',
  institution: 'Banque test',
  group: 'cash',
  balanceCents: 123_456,
  balanceDate: '2026-11-19',
  dataUntil: '2026-11-19',
  stale: false,
  balanceOnly: false,
}
const pea: DashboardAccountDto = {
  id: '10000000-0000-4000-8000-000000000003',
  name: 'PEA test',
  type: 'brokerage',
  institution: null,
  group: 'investments',
  balanceCents: 1_000_000,
  balanceDate: '2026-10-31',
  dataUntil: '2026-10-31',
  stale: false,
  balanceOnly: false,
}

const period = {
  month: '2026-11',
  dataUntil: '2026-11-19',
  status: 'partial' as const,
  throughDay: 19,
  previousMonth: '2026-10',
  previousUntil: '2026-10-19',
  defaultMonth: '2026-11',
}

const flow = {
  month: '2026-11',
  until: '2026-11-19',
  incomeCents: 0,
  expenseCents: -100_000,
  netCents: -100_000,
  oneOffIncomeCents: 0,
  oneOffExpenseCents: 0,
  savingsRate: null,
}

const overview: DashboardOverviewDto = {
  netWorth: {
    totalCents: 1_623_456,
    cashCents: 623_456,
    investmentsCents: 1_000_000,
    previousMonthEnd: '2026-10-31',
    previousMonthEndCents: 1_500_000,
    unknownBalanceCount: 0,
  },
  accounts: [checking, pea],
  period,
  current: flow,
  previous: flow,
  reviewCount: 0,
}

/** The current month: 2 000 € budgeted, 1 000 € spent by the 19th. */
const current: MonthReviewDto = {
  month: '2026-11',
  defaultMonth: '2026-11',
  current: true,
  nextMonth: '2026-12',
  period,
  closed: false,
  closedAt: null,
  nextMonthBudgeted: false,
  netWorth: {
    date: '2026-11-21',
    endCents: 1_623_456,
    previousDate: '2026-10-31',
    previousEndCents: 1_500_000,
    changeCents: 123_456,
    savedCents: -100_000,
    otherCents: 223_456,
  },
  flow,
  budget: {
    budgetCount: 4,
    targetCents: 200_000,
    spentCents: 100_000,
    remainingCents: 100_000,
    unbudgetedCents: 8_800,
    over: [],
    under: [],
  },
  missing: [],
}

/** Last month, closed, with the current month budgeted. */
const previous: MonthReviewDto = {
  ...current,
  month: '2026-10',
  current: false,
  nextMonth: '2026-11',
  period: { ...period, month: '2026-10', status: 'complete', throughDay: null },
  closed: true,
  closedAt: '2026-11-02T09:00:00.000Z',
  nextMonthBudgeted: true,
}

const coverage: CoverageDto = {
  dataUntil: '2026-11-19',
  currentMonth: '2026-11',
  defaultMonth: '2026-11',
  months: ['2026-09', '2026-10', '2026-11'],
}

function recurring(overrides: Partial<RecurringItemDto>): RecurringItemDto {
  return {
    id: '30000000-0000-4000-8000-000000000001',
    name: 'Abonnement test',
    status: 'confirmed',
    direction: 'debit',
    renewalReminder: false,
    renewalDate: null,
    ended: false,
    isSubscription: true,
    isFixedCost: false,
    confidence: 0.9,
    active: true,
    monthlyEquivalentCents: 1_000,
    endedOn: null,
    ...overrides,
  } as RecurringItemDto
}

function widget(
  type: DashboardWidgetDto['type'],
  values: Partial<DashboardWidgetDto> = {},
): DashboardWidgetDto {
  return {
    type,
    hidden: false,
    accountIds: null,
    envelopeIds: null,
    categoryIds: null,
    settings: {},
    ...values,
  }
}

const DEFAULT_LAYOUT = [
  widget('todo'),
  widget('left_to_spend'),
  widget('forecast'),
  widget('net_worth'),
  widget('tracked_budgets'),
]

function owedRow(name: string, owedCents: number) {
  return {
    contactId: '40000000-0000-4000-8000-000000000001',
    name,
    owedCents,
    openCount: 1,
    oldestOpenDate: '2026-11-01',
    oldestOpenDays: 20,
    netCents: 2_500,
  }
}

function ok<T>(data: T) {
  return Promise.resolve({ data, response: { ok: true, status: 200 } })
}
function failure() {
  return Promise.resolve({
    error: { message: 'Internal error' },
    response: { ok: false, status: 500 },
  })
}

function renderPage(banner?: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <DashboardPage banner={banner} />
    </QueryClientProvider>,
  )
}

function mockReviews(
  currentReview: MonthReviewDto = current,
  previousReview: MonthReviewDto = previous,
) {
  api.dashboardControllerReview.mockImplementation(
    (options?: { query?: { month?: string } }) =>
      ok(options?.query?.month === '2026-10' ? previousReview : currentReview),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-21T10:00:00Z'))
  mockReviews()
  api.dashboardControllerOverview.mockImplementation(() => ok(overview))
  api.coverageControllerCoverage.mockImplementation(() => ok(coverage))
  api.recurringControllerList.mockImplementation(() => ok([]))
  api.todosControllerTodos.mockImplementation(() =>
    ok({ today: '2026-11-21', todos: [] }),
  )
  api.dashboardLayoutControllerGet.mockImplementation(() =>
    ok({ custom: false, widgets: DEFAULT_LAYOUT }),
  )
  api.envelopesControllerList.mockImplementation(() => ok([]))
  api.accountsControllerList.mockImplementation(() =>
    ok(
      [checking, pea].map((account) => ({
        ...account,
        position: 0,
        archivedAt: null,
        cryptoSource: null,
      })),
    ),
  )
  api.dashboardControllerHistory.mockImplementation(() =>
    ok({
      months: [
        {
          month: '2026-09',
          incomeCents: 0,
          expenseCents: 0,
          netCents: 0,
          netWorthCents: 1_400_000,
          accounts: [
            { accountId: pea.id, type: 'brokerage', balanceCents: 800_000 },
          ],
        },
        {
          month: '2026-10',
          incomeCents: 0,
          expenseCents: 0,
          netCents: 0,
          netWorthCents: 1_500_000,
          accounts: [
            { accountId: pea.id, type: 'brokerage', balanceCents: 900_000 },
          ],
        },
        {
          month: '2026-11',
          incomeCents: 0,
          expenseCents: 0,
          netCents: 0,
          netWorthCents: 0,
          accounts: [],
        },
      ],
    }),
  )
  api.owedControllerSummary.mockImplementation(() =>
    ok({
      today: '2026-11-21',
      month: '2026-11',
      owedToMe: {
        totalCents: 4_000,
        settled: [],
        contacts: [owedRow('Alex test', 4_000)],
      },
      iOwe: {
        totalCents: 1_500,
        settled: [],
        contacts: [owedRow('Alex test', 1_500)],
      },
      expected: [],
      offers: [],
    }),
  )
  api.budgetsControllerEnvelopes.mockImplementation(() =>
    ok({
      month: '2026-11',
      current: true,
      today: '2026-11-21',
      dayOfMonth: 21,
      daysInMonth: 30,
      items: [],
    }),
  )
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DashboardPage', () => {
  it('follows today: the date under the title, no month to move between', async () => {
    renderPage()
    expect(await screen.findByText('Samedi 21 novembre')).toBeInTheDocument()
    // « D1 · Calendrier »: the month and the day on a calendar page.
    expect(screen.getByTestId('day-calendar')).toHaveTextContent('NOV.21')
    expect(screen.getByText('Samedi')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Mois précédent/ }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: 'Bilan du mois' }),
    ).not.toBeInTheDocument()
  })

  it('hides « Argent dû » while nothing is owed either way', async () => {
    api.owedControllerSummary.mockImplementation(() =>
      ok({
        today: '2026-11-21',
        month: '2026-11',
        owedToMe: { totalCents: 0, settled: [], contacts: [] },
        iOwe: { totalCents: 0, settled: [], contacts: [] },
        expected: [],
        offers: [],
      }),
    )
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({ custom: true, widgets: [widget('owed'), widget('net_worth')] }),
    )
    renderPage()
    await screen.findByTestId('net-worth-gain')
    await waitFor(() => expect(api.owedControllerSummary).toHaveBeenCalled())
    expect(
      screen.queryByRole('link', { name: 'Argent dû' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Tout est réglé')).not.toBeInTheDocument()
  })

  it('draws neither « Reste à dépenser » nor « Fin de mois », even from an old layout', async () => {
    // The owner's « A · Budgets seuls » (2026-12-11): the budgets say what
    // is left, the forecast read wrong on late statements.
    renderPage()
    await screen.findByTestId('net-worth-gain')
    expect(
      [...document.querySelectorAll('[data-element]')].map((element) =>
        element.getAttribute('data-element'),
      ),
    ).toEqual(['net_worth', 'tracked_budgets'])
    expect(
      screen.queryByRole('region', { name: 'Reste à dépenser' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /Fin de mois/ }),
    ).not.toBeInTheDocument()
    expect(api.forecastControllerForecast).not.toHaveBeenCalled()
  })

  it('shows today’s net worth, its change this month and its curve, opening the accounts', async () => {
    renderPage()
    const link = await screen.findByRole('link', { name: /Patrimoine/ })
    expect(link).toHaveAttribute('href', '/accounts')
    expect(screen.getByTestId('net-worth')).toHaveTextContent(euros(1_623_456))
    // Less than a year known: the gain since the first month end, and no
    // longer period to pick.
    expect(await screen.findByTestId('net-worth-gain')).toHaveTextContent(
      `+${euros(223_456)}`,
    )
    expect(
      screen.queryByRole('radiogroup', { name: 'Période' }),
    ).not.toBeInTheDocument()
    // The accounts themselves are on Comptes.
    expect(screen.queryByText('PEA test')).not.toBeInTheDocument()
  })

  it('switches the net worth curve between the periods the data reaches', async () => {
    // 30 month ends, 10 000 € more each month, the current month last.
    api.dashboardControllerHistory.mockImplementation(() =>
      ok({
        months: Array.from({ length: 30 }, (_, i) => ({
          month: `20${String(24 + Math.floor((i + 5) / 12))}-${String(((i + 5) % 12) + 1).padStart(2, '0')}`,
          incomeCents: 0,
          expenseCents: 0,
          netCents: 0,
          netWorthCents: 1_000_000 + i * 1_000_000,
          accounts: [],
        })),
      }),
    )
    renderPage()
    const periods = await screen.findByRole('radiogroup', { name: 'Période' })
    expect(
      within(periods)
        .getAllByRole('radio')
        .map((radio) => radio.textContent),
    ).toEqual(['1 an', '3 ans'])
    // A year: from the month end 12 months back (180 000 €) to today, a loss.
    expect(screen.getByTestId('net-worth-gain')).toHaveTextContent(
      euros(18_000_000 - 1_623_456),
    )
    await userEvent.click(within(periods).getByRole('radio', { name: '3 ans' }))
    expect(screen.getByTestId('net-worth-gain')).toHaveTextContent(
      euros(Math.abs(1_623_456 - 1_000_000)),
    )
    expect(localStorage.getItem('capi.dashboard.netWorthYears')).toBe('3')
    localStorage.clear()
  })

  it('reads a month end off the net worth curve, then today again (#1177)', async () => {
    api.dashboardControllerHistory.mockImplementation(() =>
      ok({
        months: Array.from({ length: 30 }, (_, i) => ({
          month: `20${String(24 + Math.floor((i + 5) / 12))}-${String(((i + 5) % 12) + 1).padStart(2, '0')}`,
          incomeCents: 0,
          expenseCents: 0,
          netCents: 0,
          netWorthCents: 1_000_000 + i * 1_000_000,
          accounts: [],
        })),
      }),
    )
    renderPage()
    const curve = await screen.findByRole('slider', {
      name: 'Patrimoine en fin de mois',
    })
    // The periods sit under the curve's card, not in it.
    expect(
      curve.closest('[data-slot="card"]')?.querySelector('[role="radiogroup"]'),
    ).toBeNull()
    curve.focus()
    await userEvent.keyboard('{ArrowLeft}')
    // The last month end (October 2026) in the big figure, its date in
    // place of the gain.
    expect(screen.getByTestId('net-worth')).toHaveTextContent(euros(29_000_000))
    expect(screen.getByTestId('net-worth-date')).toHaveTextContent(
      'Fin oct. 2026',
    )
    // The gain beside it, up to that month end: 180 000 € → 290 000 €.
    expect(screen.getByTestId('net-worth-gain')).toHaveTextContent(
      `+${euros(11_000_000)}`,
    )
    await userEvent.keyboard('{Escape}')
    expect(screen.getByTestId('net-worth')).toHaveTextContent(euros(1_623_456))
    expect(screen.getByTestId('net-worth-date')).toHaveTextContent(
      'Aujourd’hui',
    )
  })

  it('draws « Argent dû » like « Le mois »: the balance, the bar, the people (#1177)', async () => {
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({ custom: true, widgets: [widget('owed')] }),
    )
    renderPage()
    const figure = await screen.findByTestId('owed-figure')
    // Owed 40 €, owing 15 €: +25 € in green.
    expect(figure).toHaveTextContent(`+${euros(2_500)}`)
    const [toMe, iOwe] = Array.from(
      screen.getByTestId('owed-bar').children,
    ) as HTMLElement[]
    expect(toMe).toHaveTextContent(euros(4_000))
    expect(toMe.className).toContain('bg-primary ')
    expect(iOwe).toHaveTextContent(euros(1_500))
    expect(iOwe.className).toContain('bg-primary/25')
    // One card per person, with what is left between us.
    expect(screen.getByRole('link', { name: /Alex test/ })).toBeInTheDocument()
    expect(screen.getByTestId('owed-person-balance')).toHaveTextContent(
      `+${euros(2_500)}`,
    )
  })

  it('stays calm: no task nor warning, even when the data is old (#949)', async () => {
    api.coverageControllerCoverage.mockImplementation(() =>
      ok({ ...coverage, dataUntil: '2026-11-11' }),
    )
    api.todosControllerTodos.mockImplementation(() =>
      ok({
        today: '2026-11-21',
        todos: [
          { kind: 'import', dataUntil: '2026-11-11', ageDays: 10 },
          { kind: 'close', month: '2026-10', missing: 1 },
        ],
      }),
    )
    renderPage()
    await screen.findByTestId('net-worth-gain')
    expect(
      screen.queryByRole('region', { name: 'À faire' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Importer un relevé/)).not.toBeInTheDocument()
    expect(api.todosControllerTodos).not.toHaveBeenCalled()
  })

  it('shows skeletons while loading', () => {
    api.dashboardControllerOverview.mockImplementation(
      () => new Promise(() => {}),
    )
    renderPage()
    expect(screen.getByLabelText('Chargement')).toHaveAttribute(
      'aria-busy',
      'true',
    )
  })

  it('invites a fresh install to import a statement', async () => {
    api.dashboardControllerOverview.mockImplementation(() =>
      ok({ ...overview, accounts: [], reviewCount: 0 }),
    )
    renderPage()

    expect(await screen.findByText('Pas encore de compte')).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Importer un relevé/ }),
    ).toHaveAttribute('href', '/import')
    expect(screen.queryByTestId('left-to-spend')).not.toBeInTheDocument()
  })

  it('keeps the banner and offers a retry when loading fails', async () => {
    api.dashboardControllerOverview.mockImplementationOnce(failure)
    renderPage(<p>Bannière de test</p>)

    expect(
      await screen.findByText('Une erreur est survenue'),
    ).toBeInTheDocument()
    expect(screen.getByText('Bannière de test')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('net-worth-gain')).toBeInTheDocument()
  })

  it('draws the saved layout: its elements, in order, on their accounts', async () => {
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [
          widget('balances', { accountIds: [checking.id] }),
          widget('owed'),
          widget('net_worth', { accountIds: [pea.id] }),
          widget('left_to_spend', { hidden: true }),
        ],
      }),
    )
    renderPage()
    const balances = (
      await screen.findByRole('link', { name: 'Soldes' })
    ).closest('[data-element]') as HTMLElement
    expect(within(balances).getByText('Compte test')).toBeInTheDocument()
    expect(within(balances).queryByText('PEA test')).not.toBeInTheDocument()
    // One card per person, both sides under the name.
    expect(await screen.findByText('Alex test')).toBeInTheDocument()
    expect(screen.getByTestId('owed-person-sides')).toHaveTextContent(
      `${euros(4_000)}${euros(1_500)}`,
    )
    // On chosen accounts, never passed off as the whole net worth.
    expect(
      await screen.findByRole('link', { name: /^Patrimoine\s*1 compte$/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(euros(1_000_000))).toBeInTheDocument()
    expect(await screen.findByTestId('net-worth-gain')).toHaveTextContent(
      `+${euros(200_000)}`,
    )
    expect(screen.queryByTestId('left-to-spend')).not.toBeInTheDocument()
    expect(
      [...document.querySelectorAll('[data-element]')].map((element) =>
        element.getAttribute('data-element'),
      ),
    ).toEqual(['balances', 'owed', 'net_worth'])
  })

  it('draws no « Prélèvements » when nothing is planned', async () => {
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [widget('upcoming_debits'), widget('owed')],
      }),
    )
    api.recurringControllerList.mockImplementation(() => ok([]))
    renderPage()
    await waitFor(() => expect(api.recurringControllerList).toHaveBeenCalled())
    // Once the debits are in, the element is gone rather than « Rien de
    // prévu » (owner, 2026-12-14).
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(
      screen.queryByRole('link', { name: /Prélèvements/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('adds up the week’s debits, each with its day and no minus sign', async () => {
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({ custom: true, widgets: [widget('upcoming_debits')] }),
    )
    api.recurringControllerList.mockImplementation(() =>
      ok([
        recurring({
          id: '30000000-0000-4000-8000-000000000011',
          name: 'Loyer test',
          nextExpectedDate: '2026-11-24',
          typicalAmountCents: 95_000,
        }),
        recurring({
          id: '30000000-0000-4000-8000-000000000012',
          name: 'Eau test',
          nextExpectedDate: '2026-11-22',
          typicalAmountCents: 8_400,
        }),
        // After the 7 days: left out of the total.
        recurring({
          id: '30000000-0000-4000-8000-000000000013',
          name: 'Plus tard test',
          nextExpectedDate: '2026-12-05',
          typicalAmountCents: 1_000,
        }),
      ]),
    )
    renderPage()
    expect(await screen.findByTestId('upcoming-total')).toHaveTextContent(
      euros(103_400),
    )
    const rows = screen
      .getAllByRole('link')
      .filter((link) => /Eau test|Loyer test/.test(link.textContent))
    expect(rows.map((row) => row.textContent.replace(/\s/g, ' '))).toEqual([
      expect.stringContaining('Demain'),
      expect.stringContaining('Mar. 24'),
    ])
    expect(rows[0]).toHaveTextContent(euros(8_400))
    expect(screen.queryByText(/−/)).not.toBeInTheDocument()
    expect(screen.queryByText('Plus tard test')).not.toBeInTheDocument()
  })

  it('orders « Soldes » by balance when asked, the largest first, in its sections', async () => {
    const livret: DashboardAccountDto = {
      ...checking,
      id: '10000000-0000-4000-8000-000000000009',
      name: 'Livret test',
      type: 'savings',
      balanceCents: 500_000,
    }
    api.dashboardControllerOverview.mockImplementation(() =>
      ok({ ...overview, accounts: [checking, pea, livret] }),
    )
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [
          widget('balances', {
            accountIds: [checking.id, pea.id, livret.id],
            settings: { balancesSort: 'desc' },
          }),
        ],
      }),
    )
    renderPage()
    const balances = (
      await screen.findByRole('link', { name: 'Soldes' })
    ).closest('[data-element]') as HTMLElement
    // Liquidités first, then Placements, each by balance (owner,
    // 2026-12-14, « 1 ligne avec des sections »).
    const cash = within(
      within(balances).getByRole('region', { name: 'Liquidités' }),
    ).getAllByRole('link')
    expect(cash.map((link) => link.textContent)).toEqual([
      expect.stringContaining('Livret test'),
      expect.stringContaining('Compte test'),
    ])
    expect(
      within(
        within(balances).getByRole('region', { name: 'Placements' }),
      ).getByRole('link'),
    ).toHaveTextContent('PEA test')
  })

  it('leaves the investments to « Placements » when both are shown, the total in large', async () => {
    api.investmentsControllerSummary.mockImplementation(() =>
      ok({ accounts: [] }),
    )
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [widget('balances'), widget('investments')],
      }),
    )
    renderPage()
    const balances = (
      await screen.findByRole('link', { name: 'Soldes' })
    ).closest('[data-element]') as HTMLElement
    expect(within(balances).getByText('Compte test')).toBeInTheDocument()
    expect(within(balances).queryByText('PEA test')).not.toBeInTheDocument()
    // What is listed, added up; one section alone has no name.
    expect(screen.getByTestId('balances-total')).toHaveTextContent(
      euros(checking.balanceCents!),
    )
    expect(within(balances).queryByText('Liquidités')).not.toBeInTheDocument()
  })

  it('says when every chosen account is gone and opens its settings, saved at once', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [widget('owed'), widget('balances', { accountIds: [] })],
      }),
    )
    api.dashboardLayoutControllerReplace.mockImplementation(
      (options: { body: { widgets: DashboardWidgetDto[] } }) =>
        ok({ custom: true, widgets: options.body.widgets }),
    )
    renderPage()
    expect(await screen.findByText('Aucun compte')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Choisir' }))

    const editor = await screen.findByRole('dialog')
    // The chosen list is empty: tick one.
    await user.click(
      within(editor).getByRole('switch', { name: 'Afficher PEA test' }),
    )
    await user.click(
      within(editor).getByRole('button', { name: 'Personnaliser' }),
    )
    // ↑ on the focused handle moves the element, like a drag.
    await user.click(
      within(editor).getByRole('button', { name: 'Changer l’ordre' }),
    )
    within(editor).getByRole('button', { name: 'Déplacer Soldes' }).focus()
    await user.keyboard('{ArrowUp}')
    await user.click(
      within(editor).getByRole('switch', { name: 'Afficher Argent dû' }),
    )
    await user.click(
      within(editor).getByRole('button', { name: 'Ajouter Le mois' }),
    )
    expect(api.dashboardLayoutControllerReplace).not.toHaveBeenCalled()
    // At the bottom, out of what scrolls: always in sight.
    const save = within(editor).getByRole('button', { name: 'Enregistrer' })
    expect(save.closest('[data-slot="sheet-bar"]')).toBeNull()
    expect(save.closest('[data-sheet-scroll]')).toBeNull()
    await user.click(save)

    expect(api.dashboardLayoutControllerReplace).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          widgets: [
            widget('balances', { accountIds: [pea.id] }),
            widget('owed', { hidden: true }),
            widget('month_flows'),
          ],
        },
      }),
    )
  })

  it('drags the accounts of « Soldes » in « Mon ordre »', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    api.dashboardLayoutControllerGet.mockImplementation(() =>
      ok({
        custom: true,
        widgets: [widget('balances', { accountIds: [] })],
      }),
    )
    api.dashboardLayoutControllerReplace.mockImplementation(
      (options: { body: { widgets: DashboardWidgetDto[] } }) =>
        ok({ custom: true, widgets: options.body.widgets }),
    )
    renderPage()
    await user.click(await screen.findByRole('button', { name: 'Choisir' }))
    const editor = await screen.findByRole('dialog')
    for (const name of ['Compte test', 'PEA test']) {
      await user.click(
        within(editor).getByRole('switch', { name: `Afficher ${name}` }),
      )
    }
    // « Mon ordre »: PEA moved up, every account still shown, now in order.
    await user.click(
      within(editor).getByRole('button', { name: 'Changer l’ordre' }),
    )
    within(editor).getByRole('button', { name: 'Déplacer PEA test' }).focus()
    await user.keyboard('{ArrowUp}')
    await user.click(
      within(editor).getByRole('button', { name: 'Enregistrer' }),
    )
    expect(api.dashboardLayoutControllerReplace).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: {
          widgets: [widget('balances', { accountIds: [pea.id, checking.id] })],
        },
      }),
    )
  })
})
