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
  accountSnapshotsControllerUpsert: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerPreview: vi.fn(),
  importsControllerRemove: vi.fn(),
  modulesControllerChoose: vi.fn(),
  modulesControllerSwitch: vi.fn(),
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
  it('greys « Relier ma banque » with « Bientôt » where no bank can be connected', async () => {
    renderFlow()
    expect(
      await screen.findByRole('heading', { name: /Bienvenue,\s*Léa\./ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(api.bankConnectionsControllerList).toHaveBeenCalled(),
    )
    const bank = screen.getByRole('button', { name: /Relier ma banque/ })
    expect(bank).toBeDisabled()
    expect(bank).toHaveTextContent('Bientôt')
    expect(
      screen.getByRole('button', { name: /Déposer un relevé/ }),
    ).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Taper mon solde' }),
    ).toBeEnabled()
  })

  it('has its own way out and says where one is of the four steps', async () => {
    renderFlow()
    await screen.findByRole('heading', { name: /Bienvenue,\s*Léa\./ })
    expect(screen.getByRole('link', { name: 'Passer' })).toHaveAttribute(
      'href',
      '/dashboard',
    )
    expect(screen.getByRole('list', { name: 'Étape 1 sur 4' })).toBeVisible()
  })

  it('shows « Relier ma banque » once a bank can be connected', async () => {
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({ available: true, connections: [] }),
    )
    renderFlow()
    const bank = await screen.findByRole('button', { name: 'Relier ma banque' })
    await waitFor(() => expect(bank).toBeEnabled())
    expect(bank).not.toHaveTextContent('Bientôt')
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
    expect(
      await screen.findByRole('heading', { name: /Bienvenue,\s*Léa\./ }),
    ).toBeInTheDocument()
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
    api.welcomeControllerSummary.mockResolvedValue(
      ok({ month: null, recurring: null, savedCents: null, suggested: [] }),
    )
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Taper mon solde' }),
    )
    await userEvent.type(
      screen.getByLabelText('Solde, Compte courant'),
      '1842,50',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText('C’est noté')).toBeInTheDocument()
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

  it('adds the other accounts one at a time, each made and named for the user', async () => {
    renderFlow()
    await drop()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Continuer' }),
    )
    await screen.findByText('Dépensé en novembre')
    api.accountsControllerList.mockResolvedValue(
      ok([{ id: 'account-1', name: 'Compte courant', type: 'checking' }]),
    )

    // A savings account by its balance.
    await userEvent.click(
      screen.getByRole('button', { name: 'Ajouter un compte' }),
    )
    expect(screen.getByText('Un autre compte')).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'Taper son solde' }),
    )
    await userEvent.type(screen.getByLabelText('Solde, Livret'), '2500')
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByText('Dépensé en novembre')
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: {
          name: 'Livret',
          type: 'savings',
          balanceOnly: true,
          balanceCents: 250_000,
        },
      }),
    )

    // Another checking account by its statement: its own account.
    await userEvent.click(
      screen.getByRole('button', { name: 'Ajouter un compte' }),
    )
    await userEvent.click(screen.getByRole('radio', { name: 'Compte courant' }))
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-3' }))
    await drop()
    expect(await screen.findByText('Capi lit 3 mois')).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { name: 'Compte courant 2', type: 'checking' },
      }),
    )
    expect(api.importsControllerPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ accountId: 'account-3' }),
      }),
    )
    // Dropped: back to the month, not to the first step.
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await screen.findByText('Dépensé en novembre')

    // An investment: no statement, its value today.
    await userEvent.click(
      screen.getByRole('button', { name: 'Ajouter un compte' }),
    )
    await userEvent.click(screen.getByRole('radio', { name: 'PEA' }))
    expect(
      screen.queryByRole('button', { name: 'Déposer un relevé' }),
    ).not.toBeInTheDocument()
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-4' }))
    api.accountSnapshotsControllerUpsert.mockResolvedValue(ok({}))
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    await userEvent.click(
      screen.getByRole('button', { name: 'Taper sa valeur' }),
    )
    await userEvent.type(screen.getByLabelText('Valeur, PEA'), '8000')
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByText('Dépensé en novembre')
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { name: 'PEA', type: 'brokerage' } }),
    )
    // Its module on first: the account's routes answer 404 without it.
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'pea', enabled: true } }),
    )
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: expect.objectContaining({ id: 'account-4' }),
        body: { valueCents: 800_000 },
      }),
    )
  })
})
