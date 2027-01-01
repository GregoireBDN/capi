import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  IntegrityDto,
  ModuleStateDto,
  MonthCloseDto,
  MonthReportDto,
} from '#/api/types.gen'
import { centsToCsv, reportToCsv } from './csv'
import { ModulesProvider } from '#/lib/modules'
import { MonthClosePage } from './MonthClosePage'

const api = vi.hoisted(() => ({
  integrityControllerCheck: vi.fn(),
  transactionMergeControllerPreview: vi.fn(),
  transactionMergeControllerMerge: vi.fn(),
  monthCloseControllerGet: vi.fn(),
  monthCloseControllerUpdate: vi.fn(),
  monthCloseControllerClose: vi.fn(),
  monthCloseControllerReopen: vi.fn(),
  coverageControllerCoverage: vi.fn(),
}))
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    dismiss: vi.fn(),
  }),
)

vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast }))
const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    params,
    children,
    search: _search,
    ...props
  }: {
    to: string
    params?: Record<string, string>
    search?: unknown
    children: ReactNode
  }) => (
    <a href={to.replace('$accountId', params?.accountId ?? '')} {...props}>
      {children}
    </a>
  ),
}))

/** Synthetic data only. */
const CHECKING_ID = '30000000-0000-4000-8000-000000000001'
const PEA_ID = '30000000-0000-4000-8000-000000000002'
const GROCERIES_ID = '30000000-0000-4000-8000-000000000003'

function report(overrides: Partial<MonthReportDto> = {}): MonthReportDto {
  return {
    month: '2026-10',
    flow: {
      month: '2026-10',
      until: '2026-10-31',
      incomeCents: 250_000,
      expenseCents: -40_000,
      netCents: 210_000,
      oneOffIncomeCents: 0,
      oneOffExpenseCents: 0,
      savingsRate: 0.84,
    },
    netWorthCents: 1_200_000,
    savingsTargetCents: 60_000,
    categories: [
      {
        categoryId: GROCERIES_ID,
        name: 'Courses test',
        color: '#16a34a',
        icon: 'shopping-cart',
        kind: 'expense',
        amountCents: 40_000,
        previousAmountCents: 30_000,
        targetCents: 35_000,
      },
    ],
    oneOffs: [],
    notes: null,
    plan: null,
    ...overrides,
  }
}

function review(overrides: Partial<MonthCloseDto> = {}): MonthCloseDto {
  return {
    month: '2026-10',
    nextMonth: '2026-11',
    period: {
      month: '2026-10',
      dataUntil: '2026-11-03',
      status: 'complete',
      throughDay: null,
      previousMonth: '2026-09',
      previousUntil: null,
      defaultMonth: '2026-11',
    },
    closable: true,
    status: 'open',
    closedAt: null,
    notes: null,
    acknowledged: [],
    steps: [
      { key: 'imports', done: false },
      { key: 'review_queue', done: true },
      { key: 'recurring', done: true },
      { key: 'budget', done: true },
      { key: 'savings', done: true },
      { key: 'investments', done: false },
      { key: 'close', done: false },
    ],
    imports: {
      accounts: [
        {
          id: CHECKING_ID,
          name: 'Compte test',
          type: 'checking',
          lastDate: '2026-10-20',
          upToDate: false,
          missingDays: 11,
        },
      ],
      gaps: [
        {
          accountId: CHECKING_ID,
          accountName: 'Compte test',
          fromDate: '2026-10-02',
          toDate: '2026-10-09',
          differenceCents: -5_000,
        },
      ],
    },
    reviewQueue: { count: 0 },
    recurring: { suggestedCount: 0, priceChanges: [], chargedAfterEnd: [] },
    budget: {
      budgetCount: 1,
      targetCents: 35_000,
      spentCents: 40_000,
      remainingCents: -5_000,
      unbudgetedCents: 0,
      over: [
        {
          categoryId: GROCERIES_ID,
          slug: 'groceries',
          name: 'Courses test',
          color: null,
          icon: null,
          targetCents: 35_000,
          spentCents: 40_000,
          gapCents: 5_000,
        },
      ],
      under: [],
    },
    income: { plannedCents: 0, receivedCents: 0, shortfalls: [] },
    savings: {
      netCents: 210_000,
      targetCents: 60_000,
      gapCents: 150_000,
      envelopes: [],
    },
    investments: {
      accounts: [
        {
          id: PEA_ID,
          name: 'PEA test',
          type: 'brokerage',
          group: 'investments',
          lastDate: '2026-09-30',
          balanceOnly: false,
        },
      ],
      estimated: [],
    },
    report: report(),
    closedReport: null,
    changes: [],
    ...overrides,
  }
}

function ok<T>(data: T) {
  return Promise.resolve({ data, response: { ok: true, status: 200 } })
}

const text = (value: string | null) => (value ?? '').replace(/\s/g, ' ')

function integrity(overrides: Partial<IntegrityDto> = {}): IntegrityDto {
  return {
    month: '2026-10',
    checks: (['balances', 'crypto', 'owed', 'totals'] as const).map((key) => ({
      key,
      scope: key === 'crypto' || key === 'owed' ? 'current' : 'month',
      status: 'ok',
      count: 0,
    })),
    findings: [],
    ...overrides,
  }
}

/** The steps to tick before the close, last on the page. */
const beforeClose = () =>
  screen.findByRole('region', { name: 'Avant de clôturer' })

function renderPage(month = '2026-10', modules: ModuleStateDto[] = []) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ModulesProvider value={modules}>
        <MonthClosePage month={month} onMonthChange={vi.fn()} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

beforeEach(() => {
  vi.clearAllMocks()
  api.monthCloseControllerGet.mockImplementation(() => ok(review()))
  api.integrityControllerCheck.mockImplementation(() => ok(integrity()))
})

describe('MonthClosePage', () => {
  it('answers first: what was set aside, then the spending and the budget (#1900)', async () => {
    renderPage()

    const answer = await screen.findByRole('region', {
      name: 'Le mois en bref',
    })
    expect(api.monthCloseControllerGet).toHaveBeenCalledWith(
      expect.objectContaining({ path: { month: '2026-10' } }),
    )
    expect(answer).toHaveTextContent(text('+2 100 €'))
    expect(answer).toHaveTextContent('Mis de côté')
    expect(answer).toHaveTextContent(text('sur 2 500 €'))
    const parts = within(answer).getAllByRole('listitem')
    expect(parts.map((part) => text(part.textContent))).toEqual([
      'Dépenses 400 €',
      'Mis de côté 2 100 €',
    ])

    const budget = screen.getByRole('region', { name: 'Budget' })
    expect(budget).toHaveTextContent(text('350 €'))
    expect(
      within(budget).getByRole('meter', { name: 'Budget dépensé' }),
    ).toHaveTextContent(text('400 €50 € de trop'))

    // A name and the month's amount, each row opening its operations.
    const spending = screen.getByRole('region', { name: 'Dépenses' })
    const [row] = within(spending).getAllByRole('link')
    expect(text(row.textContent)).toBe('Courses test400 €, au-dessus du budget')
    expect(row).toHaveAttribute('href', '/transactions')
    expect(
      within(spending).getByRole('link', { name: 'Où va l’argent' }),
    ).toHaveAttribute('href', '/money-flow')
  })

  it('says what came from the savings when more went out', async () => {
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          report: report({
            flow: {
              ...report().flow,
              incomeCents: 30_000,
              netCents: -10_000,
              savingsRate: null,
            },
          }),
        }),
      ),
    )
    renderPage()

    const answer = await screen.findByRole('region', {
      name: 'Le mois en bref',
    })
    expect(answer).toHaveTextContent('Pris sur l’épargne')
    expect(answer).toHaveTextContent(text('400 € dépensés'))
    expect(
      within(answer)
        .getAllByRole('listitem')
        .map((part) => text(part.textContent)),
    ).toEqual(['Revenus 300 €', 'Pris sur l’épargne 100 €'])
  })

  it('ticks the steps done and says what is left, never budget or savings', async () => {
    renderPage()

    const steps = within(await beforeClose()).getAllByRole('listitem')
    expect(steps.map((step) => step.textContent)).toEqual([
      'Ajouter les relevés',
      'Opérations revues, fait',
      'Abonnements vérifiés, fait',
      'Mettre à jour 1 solde',
      'Chiffres vérifiés, fait',
    ])
  })

  it('opens a step left in its sheet', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Ajouter les relevés' }),
    )
    let sheet = await screen.findByRole('dialog', { name: 'Relevés importés' })
    expect(sheet).toHaveTextContent('au 20 oct., 11 jours manquants')
    expect(sheet).toHaveTextContent('entre le 2 oct. et le 9 oct.')
    expect(sheet).toHaveTextContent(text('-50,00 €'))
    expect(
      within(sheet).getByRole('link', { name: /Importer un relevé/ }),
    ).toHaveAttribute('href', '/import')

    await user.keyboard('{Escape}')
    await user.click(
      screen.getByRole('button', { name: 'Mettre à jour 1 solde' }),
    )
    sheet = await screen.findByRole('dialog', { name: 'Valeur des placements' })
    expect(sheet).toHaveTextContent('Valeur au 30 sept.')
    expect(
      within(sheet).getByRole('link', { name: 'Voir ses titres : PEA test' }),
    ).toHaveAttribute('href', expect.stringContaining(PEA_ID))
  })

  it('goes straight to the operations and subscriptions to review', async () => {
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          steps: review().steps.map((s) =>
            s.key === 'review_queue' || s.key === 'recurring'
              ? { ...s, done: false }
              : s,
          ),
          reviewQueue: { count: 3 },
          recurring: {
            suggestedCount: 2,
            priceChanges: [],
            chargedAfterEnd: [],
          },
        }),
      ),
    )
    renderPage()

    expect(
      await screen.findByRole('link', { name: 'Revoir 3 opérations' }),
    ).toHaveAttribute('href', '/transactions')
    expect(
      screen.getByRole('link', { name: 'Vérifier 2 abonnements' }),
    ).toHaveAttribute('href', '/subscriptions')
  })

  it('has no subscriptions step while that module is off (#984)', async () => {
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          steps: review().steps.map((s) =>
            s.key === 'review_queue' || s.key === 'recurring'
              ? { ...s, done: false }
              : s,
          ),
          reviewQueue: { count: 3 },
          recurring: {
            suggestedCount: 2,
            priceChanges: [],
            chargedAfterEnd: [],
          },
        }),
      ),
    )
    renderPage('2026-10', [{ id: 'subscriptions', enabled: false }])

    expect(
      await screen.findByRole('link', { name: 'Revoir 3 opérations' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/abonnement/i)).not.toBeInTheDocument()
  })

  it('lists the integrity findings with their account and day (#427)', async () => {
    const user = userEvent.setup()
    api.integrityControllerCheck.mockImplementation(() =>
      ok(
        integrity({
          checks: integrity().checks.map((check) =>
            check.key === 'balances'
              ? { ...check, status: 'findings', count: 1 }
              : check.key === 'crypto'
                ? { ...check, status: 'failed' }
                : check,
          ),
          findings: [
            {
              check: 'balances',
              code: 'balance_gap',
              accountId: CHECKING_ID,
              accountName: 'Compte test',
              date: '2026-10-20',
              fromDate: '2026-10-05',
              amountCents: -500,
              transactionId: null,
              merge: null,
              asset: null,
              quantity: null,
              readQuantity: null,
            },
          ],
        }),
      ),
    )
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Vérifier 1 point' }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(
      within(sheet).getByRole('link', { name: /Compte test/ }),
    ).toHaveAttribute('href', `/accounts/${CHECKING_ID}`)
    expect(sheet).toHaveTextContent('Écart · 5 oct.')
    expect(sheet).toHaveTextContent(text('-5,00 €'))
    expect(sheet).toHaveTextContent('Non vérifié : crypto.')
  })

  it('merges a planned operation with the bank row picked (#1905)', async () => {
    const user = userEvent.setup()
    const operation = (id: string, bookingDate: string) => ({
      id,
      name: 'Forfait test',
      rawLabel: 'PRLV FORFAIT TEST',
      bookingDate,
      amountCents: -1234,
      categoryId: null,
      categoryName: null,
      categoryColor: null,
      categoryIcon: null,
      sameMerchant: true,
    })
    const expected = operation('planned', '2026-10-06')
    const candidates = [
      operation('bank-1', '2026-10-05'),
      operation('bank-2', '2026-10-09'),
    ]
    const value = (words: string) => ({
      text: words,
      amountCents: null,
      repaidCents: null,
      direction: null,
      color: null,
      icon: null,
    })
    api.integrityControllerCheck.mockImplementation(() =>
      ok(
        integrity({
          checks: integrity().checks.map((check) =>
            check.key === 'balances'
              ? { ...check, status: 'findings', count: 1 }
              : check,
          ),
          findings: [
            {
              check: 'balances',
              code: 'manual_not_reconciled',
              accountId: CHECKING_ID,
              accountName: 'Compte test',
              date: '2026-10-06',
              fromDate: null,
              amountCents: -1234,
              transactionId: 'planned',
              asset: null,
              quantity: null,
              readQuantity: null,
              merge: { expected, candidates },
            },
          ],
        }),
      ),
    )
    api.transactionMergeControllerPreview.mockImplementation(() =>
      ok({
        expected,
        kept: candidates[1],
        takes: [{ field: 'note', values: [value('Ligne de test')] }],
        conflicts: [
          {
            field: 'category',
            expected: [value('Télécom')],
            bank: [value('Divers')],
          },
        ],
        blockedBy: null,
      }),
    )
    api.transactionMergeControllerMerge.mockImplementation(() => ok({}))
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Vérifier 1 point' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Fusionner Forfait test' }),
    )
    await user.click(await screen.findByRole('radio', { name: /9\soct/ }))
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText('Ligne de test')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Télécom' })).toBeChecked()
    expect(api.transactionMergeControllerMerge).not.toHaveBeenCalled()

    await user.click(screen.getByRole('radio', { name: 'Divers' }))
    await user.click(screen.getByRole('button', { name: 'Fusionner' }))
    await waitFor(() =>
      expect(api.transactionMergeControllerMerge).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 'planned' },
          body: {
            transactionId: 'bank-2',
            choices: [{ field: 'category', keep: 'bank' }],
          },
        }),
      ),
    )
    // Back on the list, in the same panel.
    expect(
      await screen.findByRole('heading', { name: '1 point à vérifier' }),
    ).toBeInTheDocument()
  })

  it('never holds the review back when the checks fail to load', async () => {
    const user = userEvent.setup()
    api.integrityControllerCheck.mockImplementation(() =>
      Promise.resolve({
        data: undefined,
        error: {},
        response: { ok: false, status: 500 },
      }),
    )
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Vérifier les chiffres' }),
    )
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'La vérification n’a pas pu se faire.',
    )
  })

  it('marks the planned income on the answer, the plan in the full report (#315)', async () => {
    const user = userEvent.setup()
    const FAMILY_ID = '30000000-0000-4000-8000-000000000005'
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          report: report({
            categories: [
              ...report().categories,
              {
                categoryId: FAMILY_ID,
                name: 'Famille test',
                color: null,
                icon: null,
                kind: 'income',
                amountCents: 0,
                previousAmountCents: 25_000,
                targetCents: 25_000,
              },
            ],
            plan: {
              plannedIncomeCents: 265_000,
              receivedIncomeCents: 250_000,
              budgetedExpensesCents: 35_000,
              plannedSavingsCents: 230_000,
              actualSavingsCents: 210_000,
            },
          }),
        }),
      ),
    )
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Voir toutes les dépenses' }),
    )
    const reportCard = await screen.findByRole('region', {
      name: /Rapport d’octobre 2026/,
    })
    expect(
      within(reportCard).getByRole('list', { name: 'Prévu et réalisé' }),
    ).toHaveTextContent(text('Revenus2 500 € / 2 650 € prévus'))
    expect(
      within(reportCard).getByRole('list', {
        name: 'Revenus en dessous du prévu',
      }),
    ).toHaveTextContent('Famille testpas reçu')
  })

  it('ticks the subscriptions charged after their end date as seen', async () => {
    const user = userEvent.setup()
    const charged = {
      suggestedCount: 0,
      priceChanges: [],
      chargedAfterEnd: [
        {
          id: 'r1',
          name: 'Vidéo test',
          endedOn: '2026-10-01',
          chargedOn: '2026-10-15',
          amountCents: 999,
          cancellationProofId: null,
        },
      ],
    }
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          steps: review().steps.map((s) =>
            s.key === 'recurring' ? { ...s, done: false } : s,
          ),
          recurring: charged,
        }),
      ),
    )
    api.monthCloseControllerUpdate.mockImplementation(
      ({ body }: { body: Partial<MonthCloseDto> }) =>
        ok(review({ ...body, recurring: charged })),
    )
    renderPage()

    await user.click(
      await screen.findByRole('button', { name: 'Vérifier 1 abonnement' }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(sheet).toHaveTextContent('Prélevés après la résiliation')
    expect(sheet).toHaveTextContent('Vidéo test')
    expect(sheet).toHaveTextContent(text('9,99 €'))
    await user.click(within(sheet).getByRole('button', { name: 'Vu' }))
    expect(api.monthCloseControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { month: '2026-10' },
        body: { acknowledged: ['recurring'] },
      }),
    )
  })

  describe('the note, typed on the page (#1283)', () => {
    const field = () => screen.findByRole('textbox', { name: 'Note du mois' })
    const saves = () =>
      api.monthCloseControllerUpdate.mockImplementation(
        ({ body }: { body: Partial<MonthCloseDto> }) => ok(review({ ...body })),
      )
    const fails = () =>
      api.monthCloseControllerUpdate.mockImplementation(() =>
        Promise.resolve({
          data: undefined,
          error: {},
          response: { ok: false, status: 500 },
        }),
      )

    it('saves when the field is left, without a panel', async () => {
      const user = userEvent.setup()
      saves()
      renderPage()

      await user.type(await field(), '  Mois calme.  ')
      await user.tab()
      expect(await screen.findByText('Enregistrée')).toBeInTheDocument()
      expect(api.monthCloseControllerUpdate).toHaveBeenCalledTimes(1)
      expect(api.monthCloseControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ body: { notes: 'Mois calme.' } }),
      )
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(await field()).toHaveValue('Mois calme.')
    })

    it('saves by itself while typing, keeping the space just typed', async () => {
      const user = userEvent.setup()
      saves()
      renderPage()

      await user.type(await field(), 'Mois ')
      expect(
        await screen.findByText('Enregistrée', {}, { timeout: 3_000 }),
      ).toBeInTheDocument()
      expect(await field()).toHaveValue('Mois ')
      await user.type(await field(), 'calme')
      expect(await field()).toHaveValue('Mois calme')
    })

    it('says a failed save, keeps the text and tries again', async () => {
      const user = userEvent.setup()
      fails()
      renderPage()

      await user.type(await field(), 'Mois calme.')
      await user.tab()
      const retry = await screen.findByRole('button', { name: 'Réessayer' })
      expect(toast.error).toHaveBeenCalledWith(
        'Note du mois pas enregistrée',
        expect.anything(),
      )
      expect(await field()).toHaveValue('Mois calme.')

      saves()
      await user.click(retry)
      expect(await screen.findByText('Enregistrée')).toBeInTheDocument()
    })

    it('finds the text again after leaving the page on a failed save', async () => {
      const user = userEvent.setup()
      fails()
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      })
      const page = () =>
        render(
          <QueryClientProvider client={queryClient}>
            <ModulesProvider value={[]}>
              <MonthClosePage month="2026-10" onMonthChange={vi.fn()} />
            </ModulesProvider>
          </QueryClientProvider>,
        )
      const { unmount } = page()
      await user.type(await field(), 'Mois calme.')
      unmount()
      await waitFor(() => expect(toast.error).toHaveBeenCalled())

      page()
      expect(await field()).toHaveValue('Mois calme.')
      expect(
        screen.getByRole('button', { name: 'Réessayer' }),
      ).toBeInTheDocument()
    })

    it('saves the note before the close tapped straight from the field', async () => {
      const user = userEvent.setup()
      const done = review({
        steps: review().steps.map((s) => ({ ...s, done: s.key !== 'close' })),
      })
      api.monthCloseControllerGet.mockImplementation(() => ok(done))
      let landed = false
      api.monthCloseControllerUpdate.mockImplementation(
        async ({ body }: { body: Partial<MonthCloseDto> }) => {
          await new Promise((resolve) => setTimeout(resolve, 50))
          landed = true
          return ok({ ...done, ...body })
        },
      )
      api.monthCloseControllerClose.mockImplementation(
        ({ body }: { body: Partial<MonthCloseDto> }) => {
          expect(landed).toBe(true)
          return ok(
            review({
              ...body,
              status: 'closed',
              closedAt: '2026-11-05T10:00:00.000Z',
            }),
          )
        },
      )
      renderPage()

      await user.type(await field(), 'Mois calme.')
      await user.click(
        await screen.findByRole('button', { name: 'Clôturer octobre' }),
      )
      expect(
        await screen.findByRole('button', { name: 'Rouvrir' }),
      ).toBeInTheDocument()
      expect(api.monthCloseControllerClose).toHaveBeenCalledWith(
        expect.objectContaining({ body: { notes: 'Mois calme.' } }),
      )
      // The frozen note is read, not typed.
      expect(screen.getByRole('region', { name: 'Note' })).toHaveTextContent(
        'Mois calme.',
      )
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
      expect(api.monthCloseControllerUpdate).toHaveBeenCalledTimes(1)
    })
  })

  it('confirms a close with steps left, then shows the frozen month', async () => {
    const user = userEvent.setup()
    api.monthCloseControllerClose.mockImplementation(() =>
      ok(
        review({
          status: 'closed',
          closedAt: '2026-11-05T10:00:00.000Z',
          closedReport: report(),
        }),
      ),
    )
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Clôturer' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('Il reste 2 choses à régler')
    await user.click(within(dialog).getByRole('button', { name: 'Clôturer' }))

    expect(api.monthCloseControllerClose).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { month: '2026-10' },
        body: { notes: null },
      }),
    )
    expect(
      await screen.findByRole('button', { name: 'Rouvrir' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Clôturé')).toBeInTheDocument()
    expect(
      screen.queryByRole('region', { name: 'Avant de clôturer' }),
    ).not.toBeInTheDocument()
  })

  it('closes in one tap when nothing is left', async () => {
    const user = userEvent.setup()
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          steps: review().steps.map((s) => ({
            ...s,
            done: s.key !== 'close',
          })),
        }),
      ),
    )
    api.monthCloseControllerClose.mockImplementation(() =>
      ok(review({ status: 'closed', closedAt: '2026-11-05T10:00:00.000Z' })),
    )
    renderPage()

    expect(
      await screen.findByRole('region', { name: 'Prêt à clôturer' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Clôturer octobre' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.monthCloseControllerClose).toHaveBeenCalledWith(
      expect.objectContaining({ body: { notes: null } }),
    )
  })

  it('lists the estimated investments with their values (#939, #1901)', async () => {
    const estimated = [
      { id: PEA_ID, name: 'PEA test', valueCents: 1_234_560 },
      { id: CHECKING_ID, name: 'Assurance vie test', valueCents: 800_000 },
    ].map((account) => ({ ...account, type: 'brokerage' as const }))
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(review({ investments: { accounts: [], estimated } })),
    )
    renderPage()

    const section = await screen.findByRole('region', { name: 'Placements' })
    expect(section).toHaveTextContent(text('≈ 20 346 € (estimé)'))
    expect(
      within(section)
        .getAllByRole('link')
        .map((link) => [link.getAttribute('href'), text(link.textContent)]),
    ).toEqual([
      [`/accounts/${PEA_ID}`, 'PEA test≈ 12 346 € (estimé)'],
      [`/accounts/${CHECKING_ID}`, 'Assurance vie test≈ 8 000 € (estimé)'],
    ])
  })

  it('keeps the figures of the close, flags what changed and reopens', async () => {
    const user = userEvent.setup()
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(
        review({
          status: 'closed',
          closedAt: '2026-11-05T10:00:00.000Z',
          closedReport: report(),
          report: report({
            flow: {
              ...report().flow,
              expenseCents: -44_000,
              netCents: 206_000,
            },
          }),
          changes: [
            {
              field: 'expense',
              kind: null,
              categoryId: null,
              name: null,
              closedCents: -40_000,
              currentCents: -44_000,
            },
            {
              field: 'category',
              kind: 'expense',
              categoryId: GROCERIES_ID,
              name: 'Courses test',
              closedCents: 40_000,
              currentCents: 44_000,
            },
          ],
        }),
      ),
    )
    api.monthCloseControllerReopen.mockImplementation(() => ok(review()))
    renderPage()

    // The answer keeps the figures of the close.
    expect(
      await screen.findByRole('region', { name: 'Le mois en bref' }),
    ).toHaveTextContent(text('+2 100 €'))

    await user.click(
      screen.getByRole('button', { name: 'Modifié depuis la clôture' }),
    )
    const sheet = await screen.findByRole('dialog')
    expect(sheet).toHaveTextContent(text('Dépenses-400,00 € → -440,00 €'))
    expect(sheet).toHaveTextContent(
      text('Courses test (dépense)400,00 € → 440,00 €'),
    )
    await user.keyboard('{Escape}')

    await user.click(screen.getByRole('button', { name: 'Rouvrir' }))
    expect(api.monthCloseControllerReopen).toHaveBeenCalledWith(
      expect.objectContaining({ path: { month: '2026-10' } }),
    )
    expect(
      await screen.findByRole('button', { name: 'Clôturer' }),
    ).toBeInTheDocument()
  })

  it('does not close a month that is not over', async () => {
    api.monthCloseControllerGet.mockImplementation(() =>
      ok(review({ month: '2026-11', closable: false })),
    )
    renderPage('2026-11')

    expect(
      await screen.findByRole('button', { name: 'Mois pas terminé' }),
    ).toBeDisabled()
  })
})

describe('report CSV', () => {
  it('writes cents with a decimal comma, never through floats', () => {
    expect(centsToCsv(-123_456)).toBe('-1234,56')
    expect(centsToCsv(5)).toBe('0,05')
    expect(centsToCsv(null)).toBe('')
  })

  it('lists totals and categories, quoting what needs it', () => {
    const csv = reportToCsv(
      report({
        notes: 'Note; avec "guillemets"',
        oneOffs: [
          {
            transactionId: '30000000-0000-4000-8000-000000000009',
            date: '2026-10-18',
            label: 'MAGASIN TEST',
            amountCents: -60_000,
            categoryName: null,
          },
        ],
      }),
    )
    const lines = csv.split('\r\n')
    expect(lines[0]).toBe(
      'Rubrique;Libellé;Montant (€);Mois précédent (€);Budget (€)',
    )
    expect(lines).toContain('Total;Dépenses;-400,00;;')
    expect(lines).toContain('Dépense;Courses test;400,00;300,00;350,00')
    expect(lines).toContain('Exceptionnel;2026-10-18 MAGASIN TEST;-600,00;;')
    expect(lines).toContain('Notes;"Note; avec ""guillemets""";;;')
    // No plan in a report frozen before planned income.
    expect(csv).not.toContain('Revenus prévus')
    const planned = reportToCsv(
      report({
        plan: {
          plannedIncomeCents: 265_000,
          receivedIncomeCents: 250_000,
          budgetedExpensesCents: 35_000,
          plannedSavingsCents: 230_000,
          actualSavingsCents: 210_000,
        },
      }),
    ).split('\r\n')
    expect(planned).toContain('Total;Revenus prévus;2650,00;;')
    expect(planned).toContain('Total;Épargne prévue;2300,00;;')
  })

  it('keeps labels, category names and notes from becoming formulas', () => {
    const base = report()
    const csv = reportToCsv({
      ...base,
      notes: '=HYPERLINK("https://exemple.test";"Voir")',
      categories: [{ ...base.categories[0], name: '@Courses' }],
      oneOffs: [
        {
          transactionId: '30000000-0000-4000-8000-000000000009',
          date: '2026-10-18',
          label: '=HYPERLINK("https://exemple.test")',
          amountCents: -60_000,
          categoryName: null,
        },
      ],
    })
    const lines = csv.split('\r\n')
    expect(lines).toContain(
      `Notes;"'=HYPERLINK(""https://exemple.test"";""Voir"")";;;`,
    )
    expect(lines).toContain(`Dépense;"'@Courses";400,00;300,00;350,00`)
    expect(lines).toContain(
      'Exceptionnel;"2026-10-18 =HYPERLINK(""https://exemple.test"")";-600,00;;',
    )
  })

  it('opens the year from the month picker, its one way there', async () => {
    api.coverageControllerCoverage.mockImplementation(() =>
      ok({ months: ['2026-10'], defaultMonth: '2026-10' }),
    )
    const user = userEvent.setup()
    renderPage()

    // No « L’année » card nor « ⇄ Année » label any more (owner's « A »,
    // 2026-12-18); the tile goes back to the menu.
    expect(
      await screen.findByRole('link', { name: 'Retour à Menu' }),
    ).toHaveAttribute('href', '/menu')
    expect(screen.queryByRole('link', { name: /année/i })).toBeNull()

    await user.click(
      screen.getByRole('button', {
        name: 'Octobre 2026, choisir un mois ou l’année',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Toute l’année 2026' }))
    expect(navigate).toHaveBeenCalledWith({
      to: '/year-review',
      search: { year: 2026 },
    })
  })

  it('has no year in the picker while the year module is off', async () => {
    api.coverageControllerCoverage.mockImplementation(() =>
      ok({ months: [], defaultMonth: '2026-10' }),
    )
    const user = userEvent.setup()
    renderPage('2026-10', [{ id: 'year-review', enabled: false }])
    await user.click(
      await screen.findByRole('button', {
        name: 'Octobre 2026, choisir un mois',
      }),
    )
    expect(screen.queryByRole('button', { name: /Toute l’année/ })).toBeNull()
  })
})
