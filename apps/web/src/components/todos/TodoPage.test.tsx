import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Todo } from '@capi/shared/todos'
import { TodoPage } from './TodoPage'

const api = vi.hoisted(() => ({
  accountSnapshotsControllerUpsert: vi.fn(),
  accountsControllerList: vi.fn(),
  captureControllerInbox: vi.fn(),
  captureControllerConfirm: vi.fn(),
  categoriesControllerList: vi.fn(),
  dashboardControllerOverview: vi.fn(),
  dividendProposalsControllerList: vi.fn(),
  dividendProposalsControllerRefuse: vi.fn(),
  dividendProposalsControllerTakeBack: vi.fn(),
  dividendsControllerCreate: vi.fn(),
  monthCloseControllerGet: vi.fn(),
  recurringControllerConfirm: vi.fn(),
  recurringControllerList: vi.fn(),
  recurringControllerUpdate: vi.fn(),
  todosControllerTodos: vi.fn(),
  transactionsControllerList: vi.fn(),
  transactionsControllerManualSuggestions: vi.fn(),
  transactionsControllerReviewCount: vi.fn(),
  transactionsControllerUpdate: vi.fn(),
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
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...props
  }: {
    to: string
    search?: Record<string, string>
    children: ReactNode
  }) => {
    const query = new URLSearchParams(search).toString()
    return (
      <a href={query ? `${to}?${query}` : to} {...props}>
        {children}
      </a>
    )
  },
  useNavigate: () => vi.fn(),
  useRouter: () => ({ history: { back: vi.fn() } }),
  useCanGoBack: () => false,
}))

/** Synthetic data only. */
const NOW = '2026-12-05T10:00:00Z'
const ok = (data: unknown) => () =>
  Promise.resolve({ data, response: new Response(null, { status: 200 }) })

const category = (id: string, name: string) => ({
  id,
  slug: id,
  name,
  kind: 'expense',
  color: '#d97706',
  icon: null,
  archivedAt: null,
})
const operation = (id: string, name: string, amountCents: number) => ({
  id,
  accountId: 'a1',
  bookingDate: '2026-12-03',
  amountCents,
  rawLabel: name,
  normalizedLabel: name,
  merchant: name,
  kind: 'expense',
  categoryId: null,
  needsReview: true,
  splits: [],
})
const savings = (id: string, name: string) => ({
  id,
  name,
  type: 'savings',
  group: 'cash',
  balanceOnly: true,
  stale: true,
  balanceCents: 120_000,
  balanceDate: '2026-10-31',
})
const subscription = (id: string, name: string) => ({
  id,
  name,
  status: 'suggested',
  cadence: 'monthly',
  typicalAmountCents: -999,
  termMonths: null,
  nextExpectedDate: '2026-12-07',
  lastSeenDate: '2026-11-07',
})

const dividend = (announcedId: string, securityName: string) => ({
  announcedId,
  accountId: 'pea',
  accountName: 'PEA',
  isin: 'ZZ00MSCIWD03',
  securityName,
  exDay: '2026-12-01',
  paidOn: '2026-12-03',
  quantity: '3',
  amountPerShare: '5.5',
  currency: 'EUR',
  amountCents: 1_650,
})

/** The API as it stands: what is done leaves its lists. */
let todos: Todo[]
let operations: ReturnType<typeof operation>[]

function show(width: 'phone' | 'computer') {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: width === 'computer' && query.includes('min-width: 768px'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as unknown as MediaQueryList,
  )
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <TodoPage />
    </QueryClientProvider>,
  )
  return userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
}

const card = (name: string) => screen.findByRole('region', { name })
const step = (name: string | RegExp) => screen.getByRole('button', { name })
const REVIEW = 'Opérations à classer'

describe('« À faire », step by step (#1868)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(NOW))
    todos = [
      { kind: 'balances', count: 2 },
      { kind: 'import', dataUntil: '2026-11-28', ageDays: 7 },
      { kind: 'review', count: 2 },
      { kind: 'subscriptions', count: 1 },
      { kind: 'close', month: '2026-11', missing: 1 },
    ]
    operations = [
      operation('t1', 'Epicerie test', -1_250),
      operation('t2', 'Bistrot test', -3_400),
    ]
    for (const call of Object.values(api)) call.mockReset()
    api.todosControllerTodos.mockImplementation(() =>
      ok({ today: '2026-12-05', todos })(),
    )
    api.transactionsControllerList.mockImplementation(() =>
      ok({ items: operations, total: operations.length, nextCursor: null })(),
    )
    api.transactionsControllerUpdate.mockImplementation(
      ({ path }: { path: { id: string } }) => {
        const done = operations.find(({ id }) => id === path.id)
        operations = operations.filter(({ id }) => id !== path.id)
        if (operations.length === 0)
          todos = todos.filter(({ kind }) => kind !== 'review')
        return ok({ ...done, needsReview: false })()
      },
    )
    api.transactionsControllerManualSuggestions.mockImplementation(
      ok({ items: [], categoryIds: [] }),
    )
    api.transactionsControllerReviewCount.mockImplementation(ok({ count: 2 }))
    api.categoriesControllerList.mockImplementation(
      ok([
        category('shop', 'Courses'),
        category('food', 'Restaurants'),
        category('fun', 'Loisirs'),
        category('home', 'Maison'),
      ]),
    )
    api.captureControllerInbox.mockImplementation(ok({ lines: [] }))
    api.accountsControllerList.mockImplementation(ok([]))
    api.dashboardControllerOverview.mockImplementation(
      ok({
        accounts: [savings('s1', 'Livret test'), savings('s2', 'Joint test')],
      }),
    )
    api.recurringControllerList.mockImplementation(
      ok([subscription('r1', 'Musique test')]),
    )
    api.monthCloseControllerGet.mockImplementation(ok({ report: null }))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('on a phone', () => {
    it('shows one task, and goes to any other from its icon', async () => {
      const user = show('phone')
      expect(await card('Mes soldes')).toHaveTextContent('Livret test')
      expect(screen.getAllByRole('region')).toHaveLength(1)
      const strip = screen.getByRole('list', { name: 'Étapes' })
      expect(
        within(strip)
          .getAllByRole('button')
          .map((button) => button.getAttribute('aria-label')),
      ).toEqual([
        'Mes soldes',
        'Relevé de la banque',
        REVIEW,
        'Abonnement trouvé',
        'Clôturer novembre',
      ])
      expect(step('Mes soldes')).toHaveAttribute('aria-current', 'step')
      await user.click(step(REVIEW))
      expect(await card(REVIEW)).toHaveTextContent('Epicerie test')
      expect(step(REVIEW)).toHaveAttribute('aria-current', 'step')
    })

    it('files an operation from a category, then shows the next one', async () => {
      const user = show('phone')
      await card('Mes soldes')
      await user.click(step(REVIEW))
      await user.click(await screen.findByRole('button', { name: 'Courses' }))
      await waitFor(async () =>
        expect(await card(REVIEW)).toHaveTextContent('Bistrot test'),
      )
      expect(api.transactionsControllerUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: 't1' },
          body: expect.objectContaining({ categoryId: 'shop' }) as unknown,
        }),
      )
      // The last one filed: the step is ticked, the next one comes.
      expect(screen.queryByRole('img', { name: 'Étape faite' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Restaurants' }))
      expect(await card('Abonnement trouvé')).toHaveTextContent('Musique test')
      expect(screen.getByRole('img', { name: 'Étape faite' })).toBeVisible()
    })

    it('passes a task with « Plus tard », and keeps it at the end', async () => {
      todos = [
        { kind: 'import', dataUntil: '2026-11-28', ageDays: 7 },
        { kind: 'close', month: '2026-11', missing: 1 },
      ]
      const user = show('phone')
      await card('Relevé de la banque')
      await user.click(step('Plus tard'))
      await card('Clôturer novembre')
      await user.click(step('Plus tard'))
      expect(screen.getByText('Fini pour aujourd’hui')).toBeVisible()
      await user.click(step(/^Relevé de la banque/))
      expect(await card('Relevé de la banque')).toBeVisible()
    })

    it('confirms a dividend found in its filled panel, corrected after tax (#1658)', async () => {
      let found = [dividend('d1', 'Titre Un'), dividend('d2', 'Titre Deux')]
      todos = [{ kind: 'dividends', count: 2 }]
      const answered = (id: string) => {
        found = found.filter(({ announcedId }) => announcedId !== id)
        return ok({ dividends: [] })()
      }
      api.dividendProposalsControllerList.mockImplementation(() => ok(found)())
      api.dividendsControllerCreate.mockImplementation(
        ({ body }: { body: { announcedId: string } }) =>
          answered(body.announcedId),
      )
      api.dividendProposalsControllerRefuse.mockImplementation(
        ({ path }: { path: { announcedId: string } }) =>
          answered(path.announcedId),
      )
      const user = show('phone')
      const shown = await card('Dividendes trouvés')
      expect(await within(shown).findByText('Titre Un')).toBeInTheDocument()
      expect(shown.textContent).toMatch(/Dividende du 3 déc\..*16,50\s€/u)
      expect(shown.textContent).toMatch(/Avant impôt3 × 5,50\s€/u)
      await user.click(within(shown).getByRole('button', { name: 'Reçu' }))
      const panel = await screen.findByRole('dialog')
      const amount = within(panel).getByLabelText('Montant net')
      expect(amount).toHaveValue('16,50')
      await user.clear(amount)
      await user.type(amount, '11,55')
      await user.click(
        within(panel).getByRole('button', { name: 'Enregistrer' }),
      )
      await waitFor(() =>
        expect(api.dividendsControllerCreate).toHaveBeenCalledWith(
          expect.objectContaining({
            path: { id: 'pea' },
            body: {
              paidOn: '2026-12-03',
              amountCents: 1_155,
              announcedId: 'd1',
            },
          }),
        ),
      )
      const next = await screen.findByText('Titre Deux')
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      )
      await user.click(
        within(next.closest('section')!).getByRole('button', {
          name: 'Pas reçu',
        }),
      )
      await waitFor(() =>
        expect(api.dividendProposalsControllerRefuse).toHaveBeenCalledWith(
          expect.objectContaining({
            path: { id: 'pea', announcedId: 'd2' },
          }),
        ),
      )
    })

    it('says when everything is up to date', async () => {
      todos = []
      show('phone')
      expect(await screen.findByText('Tout est à jour')).toBeVisible()
      expect(screen.queryByRole('list', { name: 'Étapes' })).toBeNull()
    })
  })

  describe('on a computer', () => {
    it('numbers the tasks, the first one open, and goes to any other', async () => {
      const user = show('computer')
      expect(await card('Mes soldes')).toBeVisible()
      expect(screen.getAllByRole('region')).toHaveLength(1)
      const path = screen.getByRole('list', { name: 'Étapes' })
      expect(
        within(path)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual([
        expect.stringMatching(/^1Mes soldes/),
        '2Relevé de la banque',
        expect.stringMatching(/^3Opérations à classer.*2/),
        '4Abonnement trouvé',
        '5Clôturer novembre',
      ])
      await user.click(step(/^Opérations à classer/))
      expect(await card(REVIEW)).toHaveTextContent('Epicerie test')
      expect(screen.getAllByRole('region')).toHaveLength(1)
      expect(step(/^Mes soldes/)).toBeVisible()
    })

    it('ticks a task done, under its name, and opens the next one', async () => {
      operations = [operation('t1', 'Epicerie test', -1_250)]
      todos = [
        { kind: 'review', count: 1 },
        { kind: 'subscriptions', count: 1 },
      ]
      const user = show('computer')
      await user.click(await screen.findByRole('button', { name: 'Courses' }))
      expect(await card('Abonnement trouvé')).toHaveTextContent('Musique test')
      const [first] = screen.getAllByRole('listitem')
      expect(first).toHaveTextContent('Opération à classer')
      expect(
        within(first).getByRole('img', { name: 'Étape faite' }),
      ).toBeVisible()
      // Put off, the last one leaves the end of the round.
      await user.click(step('Plus tard'))
      expect(screen.getByText('Fini pour aujourd’hui')).toBeVisible()
    })

    it('saves the balances typed together', async () => {
      const user = show('computer')
      const balances = await card('Mes soldes')
      api.accountSnapshotsControllerUpsert.mockImplementation(ok({}))
      await user.type(
        within(balances).getByRole('textbox', { name: /Joint test/ }),
        '1300',
      )
      await user.click(
        within(balances).getByRole('button', { name: 'Enregistrer' }),
      )
      await waitFor(() =>
        expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledOnce(),
      )
      expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
        expect.objectContaining({ path: { id: 's2', date: '2026-12-05' } }),
      )
    })

    it('leaves a captured payment to its own card (#1017)', async () => {
      todos = [
        { kind: 'review', count: 1 },
        { kind: 'capture', count: 1 },
      ]
      api.captureControllerInbox.mockImplementation(
        ok({
          lines: [
            {
              id: 't1',
              day: '2026-12-03',
              amountCents: -1_250,
              merchant: 'Epicerie test',
              card: null,
              source: 'dictation',
              capturedAmount: null,
              capturedCurrency: null,
              categoryId: null,
              accountId: 'a1',
              newCard: false,
            },
          ],
        }),
      )
      const user = show('computer')
      await waitFor(async () =>
        expect(await card('Opération à classer')).toHaveTextContent(
          'Bistrot test',
        ),
      )
      await user.click(step('Paiement noté'))
      expect(await card('Paiement noté')).toHaveTextContent('Epicerie test')
    })

    it('closes a month on its own page', async () => {
      const user = show('computer')
      await card('Mes soldes')
      await user.click(step('Clôturer novembre'))
      const month = await card('Clôturer novembre')
      expect(
        within(month).getByRole('link', { name: 'Clôturer' }),
      ).toHaveAttribute('href', '/month-review?month=2026-11')
    })
  })
})
