import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS } from '@capi/shared/modules'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { WelcomeFlow } from './WelcomeFlow'

const api = vi.hoisted(() => ({
  accountsControllerCreate: vi.fn(),
  accountsControllerList: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerPreview: vi.fn(),
  importsControllerRemove: vi.fn(),
  modulesControllerChoose: vi.fn(),
  welcomeControllerSummary: vi.fn(),
}))
vi.mock('#/api', () => api)

const navigate = vi.fn()
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: vi.fn() }),
}))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })

const row = (index: number, status = 'new') => ({
  index,
  lineNumber: index + 2,
  amountCents: -1_000,
  status,
  categoryId: index % 2 ? 'groceries' : null,
  needsReview: false,
  manualMatch: null,
})

const preview = (rows = [row(0), row(1), row(2)]) => ({
  id: 'import-1',
  accountId: 'account-1',
  status: 'pending',
  periodStart: '2026-09-02',
  periodEnd: '2026-11-27',
  preview: {
    issues: [],
    ignoredColumns: [],
    rows,
    unmatchedManual: [],
    missingExpected: [],
  },
})

const summary = {
  month: {
    month: '2026-11',
    status: 'complete',
    throughDay: null,
    expenseCents: 184_200,
    categories: [
      {
        categoryId: 'groceries',
        slug: 'groceries',
        name: 'Courses',
        color: '#d97706',
        icon: 'shopping-basket',
        spentCents: 41_200,
      },
    ],
    restCents: 143_000,
  },
  recurring: { count: 6, monthlyCents: 8_700 },
  savedCents: 23_000,
  suggested: ['subscriptions', 'envelopes'],
}

function renderFlow() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <ModulesProvider
        value={MODULE_IDS.map((id) => ({
          id,
          enabled: MODULES[id].defaultOn,
        }))}
      >
        <WelcomeFlow name="Léa" />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

const drop = () =>
  userEvent.upload(
    screen.getByLabelText('Relevé à déposer'),
    new File(['Date;Libellé'], 'releve.csv', { type: 'text/csv' }),
  )

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset())
  navigate.mockReset()
  api.bankConnectionsControllerList.mockResolvedValue(
    ok({ available: false, connections: [] }),
  )
  api.accountsControllerList.mockResolvedValue(ok([]))
  api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-1' }))
  api.importsControllerPreview.mockResolvedValue(ok(preview()))
  api.importsControllerCommit.mockResolvedValue(ok(preview()))
  api.importsControllerRemove.mockResolvedValue(ok({}))
  api.welcomeControllerSummary.mockResolvedValue(ok(summary))
  api.modulesControllerChoose.mockResolvedValue({ data: {} })
})

describe('WelcomeFlow (#1536)', () => {
  it('offers the bank only where one can be connected', async () => {
    renderFlow()
    expect(await screen.findByText('Bienvenue, Léa')).toBeInTheDocument()
    await waitFor(() =>
      expect(api.bankConnectionsControllerList).toHaveBeenCalled(),
    )
    expect(
      screen.queryByRole('button', { name: 'Relier ma banque' }),
    ).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Déposer un relevé' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Taper mon solde' }),
    ).toBeInTheDocument()
  })

  it('shows « Relier ma banque » once a bank can be connected', async () => {
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({ available: true, connections: [] }),
    )
    renderFlow()
    expect(
      await screen.findByRole('button', { name: 'Relier ma banque' }),
    ).toBeInTheDocument()
  })

  it('writes nothing before « Continuer », then tells the month and the needs', async () => {
    renderFlow()
    await drop()
    // The checking account is made for the user, the file only previewed.
    expect(await screen.findByText('Capi lit 3 mois')).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { name: 'Compte courant', type: 'checking' },
      }),
    )
    expect(screen.getByText('3 opérations')).toBeInTheDocument()
    expect(screen.getByText('1 catégorie')).toBeInTheDocument()
    expect(api.importsControllerCommit).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText('Dépensé en novembre')).toBeInTheDocument()
    expect(api.importsControllerCommit).toHaveBeenCalledTimes(1)
    expect(screen.getByText('6 abonnements')).toBeInTheDocument()
    expect(screen.getByText('Mis de côté')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(
      screen.getByRole('button', { name: '6 abonnements trouvés' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
    )
  })

  it('drops the import on « Annuler »', async () => {
    renderFlow()
    await drop()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Annuler' }),
    )
    expect(await screen.findByText('Bienvenue, Léa')).toBeInTheDocument()
    expect(api.importsControllerRemove).toHaveBeenCalledWith(
      expect.objectContaining({ path: { id: 'import-1' } }),
    )
    expect(api.importsControllerCommit).not.toHaveBeenCalled()
  })

  it('sends a preview with something to decide to its review page', async () => {
    api.importsControllerPreview.mockResolvedValue(
      ok(preview([row(0), row(1, 'conflict')])),
    )
    renderFlow()
    await drop()
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: '/import/$importId',
        params: { importId: 'import-1' },
      }),
    )
    expect(api.importsControllerCommit).not.toHaveBeenCalled()
  })

  it('makes a « Solde seul » account from a typed balance', async () => {
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Taper mon solde' }),
    )
    await userEvent.type(
      screen.getByLabelText('Solde du compte courant'),
      '1842,50',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText(/On garde quoi/)).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Compte courant',
          type: 'checking',
          balanceOnly: true,
          balanceCents: 184_250,
        },
      }),
    )
  })
})
