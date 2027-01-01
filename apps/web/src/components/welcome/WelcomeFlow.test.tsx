import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS } from '@capi/shared/modules'
import type * as Router from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { WelcomeFlow } from './WelcomeFlow'

const api = vi.hoisted(() => ({
  accountHoldingsControllerCreate: vi.fn(),
  accountHoldingsControllerList: vi.fn(),
  accountsControllerCreate: vi.fn(),
  accountsControllerList: vi.fn(),
  accountSnapshotsControllerUpsert: vi.fn(),
  assetPriceControllerPrice: vi.fn(),
  bankConnectionsControllerList: vi.fn(),
  cryptoControllerPortfolio: vi.fn(),
  importsControllerCommit: vi.fn(),
  importsControllerPreview: vi.fn(),
  importsControllerRemove: vi.fn(),
  modulesControllerChoose: vi.fn(),
  modulesControllerSwitch: vi.fn(),
  oAuthControllerMetadata: vi.fn(),
  positionsControllerGet: vi.fn(),
  positionsControllerRemoveLine: vi.fn(),
  positionsControllerUpsertLine: vi.fn(),
  securitiesSearchControllerSearch: vi.fn(),
  userKeysControllerConfirmRecoveryKey: vi.fn(),
  userKeysControllerCreateRecoveryKey: vi.fn(),
  userKeysControllerStatus: vi.fn(),
  welcomeControllerSummary: vi.fn(),
}))
vi.mock('#/api', () => api)

const navigate = vi.fn()
/** The page's history, as the browser keeps it; new for each test. */
const browser = vi.hoisted(() => ({
  history: undefined as unknown as Router.RouterHistory,
}))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => navigate,
  useRouter: () => ({ invalidate: vi.fn(), history: browser.history }),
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
        <WelcomeFlow name="Léa" email="lea@example.test" />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

const pick = (name: string | RegExp) =>
  userEvent.click(screen.getByRole('button', { name }))

/** A statement: from the first screen, its bank, then the file. */
const drop = async (bank: string | RegExp = 'Autre banque') => {
  // On the first screen only: another account's statement asks no bank.
  if (screen.queryByRole('heading', { name: /Bienvenue/ })) {
    await pick(/Déposer un relevé/)
    await pick(bank)
  }
  await userEvent.upload(
    screen.getByLabelText('Relevé à déposer'),
    new File(['Date;Libellé'], 'releve.csv', { type: 'text/csv' }),
  )
}

/** « Taper mon solde », for a bank Capi has no guide for. */
const toBalance = async () => {
  await userEvent.click(
    await screen.findByRole('button', { name: /Taper mon solde/ }),
  )
  await pick('Autre banque')
}

/** The browser's back key. */
const goBack = () => act(() => browser.history.back())
/** How many entries the welcome put over the page it was opened on. */
const entries = () => browser.history.length - 2

beforeEach(async () => {
  const { createMemoryHistory } = await vi.importActual<typeof Router>(
    '@tanstack/react-router',
  )
  browser.history = createMemoryHistory({
    initialEntries: ['/inscription', '/bienvenue'],
  })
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
  api.oAuthControllerMetadata.mockResolvedValue(
    ok({ issuer: 'https://mcp.example.test' }),
  )
  // A recovery key already kept: the welcome ends on « Demande à ton IA ».
  api.userKeysControllerStatus.mockResolvedValue(
    ok({ hasKey: true, unlocked: true, recoveryKey: 'confirmed' }),
  )
})

/** « On garde quoi ? », card after card, to what is kept. */
async function answerAll(answer: 'Oui' | 'Non' = 'Non') {
  await screen.findByRole('heading', { name: /On garde quoi/ })
  while (screen.queryByRole('button', { name: answer })) await pick(answer)
}

/** Past what is kept, to « Demande à ton IA ». */
async function toAssistant() {
  await pick('Continuer')
  await screen.findByRole('heading', { name: 'Demande à ton IA' })
}

/** From the first screen to « Demande à ton IA ». */
async function toTheEnd() {
  await toBalance()
  await userEvent.type(screen.getByLabelText('Solde, Compte courant'), '1200')
  await pick('Continuer')
  await screen.findByText('Tu as')
  await pick('Continuer')
  await answerAll()
  await toAssistant()
}

describe('WelcomeFlow (#1536)', () => {
  it('opens the guided demo from the first screen, writing nothing (#1913)', async () => {
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Voir un exemple' }),
    )
    expect(navigate).toHaveBeenCalledWith({ to: '/demo' })
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()
  })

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
      screen.getByRole('button', { name: /Taper mon solde/ }),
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
    const bank = await screen.findByRole('button', { name: /Relier ma banque/ })
    await waitFor(() => expect(bank).toBeEnabled())
    expect(bank).not.toHaveTextContent('Bientôt')
  })

  it('writes nothing before « Continuer », then tells the month and the needs', async () => {
    renderFlow()
    await screen.findByRole('button', { name: /Déposer un relevé/ })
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

    await pick('Continuer')
    await screen.findByText('Tu as')
    await pick('Continuer')
    expect(
      await screen.findByText('Capi en a trouvé 6 dans ton relevé.'),
    ).toBeInTheDocument()
    await answerAll('Oui')
    await toAssistant()
    await pick('C’est parti')
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
    )
  })

  it('links Claude at the end, the others « Bientôt disponible » (#1910)', async () => {
    renderFlow()
    await toTheEnd()
    for (const name of ['ChatGPT', 'Gemini']) {
      const soon = screen.getByRole('button', { name: new RegExp(name) })
      expect(soon).toBeDisabled()
      expect(soon).toHaveTextContent('Bientôt disponible')
    }
    expect(api.modulesControllerSwitch).not.toHaveBeenCalled()
    await pick('Claude')
    expect(
      await screen.findByText('https://mcp.example.test/mcp'),
    ).toBeInTheDocument()
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'assistant', enabled: true } }),
    )
    await pick('Retour')
    await screen.findByRole('heading', { name: 'Demande à ton IA' })
    await pick('C’est parti')
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
    )
  })

  it('drops the import on « Annuler »', async () => {
    renderFlow()
    await screen.findByRole('button', { name: /Déposer un relevé/ })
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
    await screen.findByRole('button', { name: /Déposer un relevé/ })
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
    await toBalance()
    await userEvent.type(
      screen.getByLabelText('Solde, Compte courant'),
      '1842,50',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
    expect(await screen.findByText('Tu as')).toBeInTheDocument()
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

  it('asks the bank before a statement, shows where its file is, and makes the account there', async () => {
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: /Déposer un relevé/ }),
    )
    expect(
      screen.getByRole('heading', { name: 'Ta banque ?' }),
    ).toBeInTheDocument()
    // No file is asked before the bank is known.
    expect(
      screen.queryByRole('button', { name: 'J’ai déjà mon fichier' }),
    ).not.toBeInTheDocument()
    await pick(/^CIC/)
    expect(screen.getByRole('heading', { name: /CIC/ })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Sur le site/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'J’ai déjà mon fichier' }),
    ).toBeInTheDocument()
    await drop()
    expect(await screen.findByText('Capi lit 3 mois')).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { name: 'Compte courant', type: 'checking', institution: 'CIC' },
      }),
    )
  })

  it('asks the bank before a balance, and « Retour » goes one screen back', async () => {
    api.welcomeControllerSummary.mockResolvedValue(
      ok({ month: null, recurring: null, savedCents: null, suggested: [] }),
    )
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: /Taper mon solde/ }),
    )
    await pick(/^CIC/)
    expect(screen.getByRole('heading', { name: /CIC/ })).toBeInTheDocument()
    await pick('Retour')
    expect(
      screen.getByRole('heading', { name: 'Ta banque ?' }),
    ).toBeInTheDocument()
    await pick('Retour')
    expect(
      await screen.findByRole('heading', { name: /Bienvenue,\s*Léa\./ }),
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: /Taper mon solde/ }),
    )
    await pick(/^CIC/)
    await userEvent.type(screen.getByLabelText('Solde, Compte courant'), '950')
    await pick('Continuer')
    expect(await screen.findByText('Tu as')).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          name: 'Compte courant',
          type: 'checking',
          institution: 'CIC',
          balanceOnly: true,
          balanceCents: 95_000,
        },
      }),
    )
  })

  it('adds the other accounts one at a time, each made and named for the user', async () => {
    renderFlow()
    await screen.findByRole('button', { name: /Déposer un relevé/ })
    await drop()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Continuer' }),
    )
    await screen.findByText('Dépensé en novembre')
    const accounts = [
      {
        id: 'account-1',
        name: 'Compte courant',
        type: 'checking',
        balanceCents: 120_000,
      },
    ]
    api.accountsControllerList.mockImplementation(() =>
      Promise.resolve(ok([...accounts])),
    )
    await pick('Continuer')
    await screen.findByText('Tu as')
    const made = (account: (typeof accounts)[number]) =>
      api.accountsControllerCreate.mockImplementation(() => {
        accounts.push(account)
        return Promise.resolve(ok(account))
      })

    // A savings account by its balance: the total and its line follow.
    made({
      id: 'account-2',
      name: 'Livret',
      type: 'savings',
      balanceCents: 250_000,
    })
    await pick('Livret')
    await pick('Taper son solde')
    await userEvent.type(screen.getByLabelText('Solde, Livret'), '2500')
    await pick('Continuer')
    expect(await screen.findByText(/^3\s700\s€$/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Livret/ })).toHaveTextContent(
      /2\s500\s€/,
    )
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
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-3' }))
    await pick('Autre compte courant')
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
    // Dropped: back to « Tu as », not to the first step.
    await pick('Annuler')
    await screen.findByText('Tu as')

    // An investment without titles: no statement, its value today.
    api.accountSnapshotsControllerUpsert.mockResolvedValue(ok({}))
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-4' }))
    await pick('Assurance vie')
    await userEvent.type(screen.getByLabelText('Valeur, Assurance vie'), '8000')
    await pick('Continuer')
    await screen.findByText('Tu as')
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { name: 'Assurance vie', type: 'life_insurance' },
      }),
    )
    // Its module on first: the account's routes answer 404 without it.
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { id: 'life-insurance', enabled: true },
      }),
    )
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        path: expect.objectContaining({ id: 'account-4' }),
        body: { valueCents: 800_000 },
      }),
    )
  })

  it('makes a PEA of its titles, one at a time, never of a balance (#1955)', async () => {
    const world = {
      isin: 'ZZ00MSCIWD03',
      name: 'ETF Monde (test)',
      ticker: 'MND',
      kind: 'etf',
      priceEur: null as string | null,
    }
    const accounts = [
      {
        id: 'account-1',
        name: 'Compte courant',
        type: 'checking',
        balanceCents: 1_000,
        archivedAt: null,
      },
    ]
    const held: Array<object> = []
    api.accountsControllerList.mockImplementation(() =>
      Promise.resolve(ok([...accounts])),
    )
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    api.securitiesSearchControllerSearch.mockResolvedValue(ok([world]))
    api.positionsControllerGet.mockImplementation(() =>
      Promise.resolve(
        ok({
          lines: [...held],
          totals: { pricedValueCents: held.length * 306_200 },
        }),
      ),
    )
    renderFlow()
    await toBalance()
    await userEvent.type(screen.getByLabelText('Solde, Compte courant'), '10')
    await pick('Continuer')
    await screen.findByText('Tu as')
    api.accountsControllerCreate.mockClear()

    await pick('PEA')
    expect(await screen.findByText('MND · ETF')).toBeInTheDocument()
    expect(screen.queryByLabelText('Valeur, PEA')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled()
    await userEvent.click(
      await screen.findByRole('button', { name: /ETF Monde/ }),
    )
    // Nothing is made before a title is kept.
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Quantité'), '5')
    await userEvent.type(screen.getByLabelText('Prix d’un titre'), '612,40')
    expect(screen.getByText(/^3\s062\s€$/)).toBeInTheDocument()

    // A title refused: the account already made is used by the next try.
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-5' }))
    api.positionsControllerUpsertLine.mockResolvedValueOnce({
      error: {},
      response: { ok: false, status: 500 },
    })
    await pick('Ajouter')
    expect(
      await screen.findByText('Pas enregistré, réessaie'),
    ).toBeInTheDocument()
    api.positionsControllerUpsertLine.mockImplementation(() => {
      accounts.push({
        id: 'account-5',
        name: 'PEA',
        type: 'brokerage',
        balanceCents: 306_200,
        archivedAt: null,
      })
      held.push({
        ...world,
        quantity: '5',
        unitCostEur: null,
        priceEur: '612.4',
        valueCents: 306_200,
      })
      return Promise.resolve(ok({}))
    })
    await pick('Ajouter')
    const line = await screen.findByRole('button', { name: /5 × 612,40/ })
    expect(line).toHaveTextContent(/3\s062\s€/)
    expect(api.accountsControllerCreate).toHaveBeenCalledTimes(1)
    expect(api.accountsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({ body: { name: 'PEA', type: 'brokerage' } }),
    )
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'pea', enabled: true } }),
    )
    expect(api.positionsControllerUpsertLine).toHaveBeenLastCalledWith(
      expect.objectContaining({
        path: { id: 'account-5', isin: world.isin },
        body: {
          name: world.name,
          quantity: '5',
          unitCostEur: null,
          priceEur: '612.4',
        },
      }),
    )

    // Touched again, it is corrected or taken off.
    await userEvent.click(line)
    expect(screen.getByLabelText('Quantité')).toHaveValue('5')
    api.positionsControllerRemoveLine.mockImplementation(() => {
      held.pop()
      return Promise.resolve(ok(undefined))
    })
    await pick('Retirer')
    expect(await screen.findByText('MND · ETF')).toBeInTheDocument()
    expect(api.positionsControllerRemoveLine).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'account-5', isin: world.isin },
      }),
    )
  })

  it('adds a crypto by its quantity and a meal card by its balance (#1910)', async () => {
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    api.accountSnapshotsControllerUpsert.mockResolvedValue(ok({}))
    const bitcoin = {
      id: 'h-1',
      assetId: 'bitcoin',
      symbol: 'BTC',
      name: 'Bitcoin',
      quantity: '0.0012',
      priceEur: '80000',
      valueCents: 9_600,
      origin: 'manual',
    }
    api.accountHoldingsControllerCreate.mockResolvedValue(ok(bitcoin))
    api.accountHoldingsControllerList.mockResolvedValue(
      ok({ holdings: [bitcoin], totals: { valueCents: 9_600 } }),
    )
    api.assetPriceControllerPrice.mockResolvedValue(
      ok({ assetId: 'bitcoin', priceEur: '80000' }),
    )
    api.cryptoControllerPortfolio.mockResolvedValue(
      ok({ accounts: [], assets: [bitcoin], totals: { valueCents: 9_600 } }),
    )
    renderFlow()
    await toBalance()
    await userEvent.type(screen.getByLabelText('Solde, Compte courant'), '10')
    await pick('Continuer')
    await screen.findByText('Tu as')

    await pick('Crypto')
    await pick('Taper mes cryptos')
    await pick(/^Bitcoin/)
    await userEvent.type(screen.getByLabelText('Quantité'), '0,00')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Quantité'), '12')
    await pick('Ajouter')
    await screen.findByPlaceholderText('En ajouter une autre')
    await pick('Continuer')
    await screen.findByRole('button', { name: 'Ajouter autre chose' })
    await pick('Continuer')
    await screen.findByText('Tu as')
    expect(api.modulesControllerSwitch).toHaveBeenCalledWith(
      expect.objectContaining({ body: { id: 'crypto', enabled: true } }),
    )
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          name: 'Crypto',
          type: 'crypto',
          cryptoSource: 'manual',
        }),
      }),
    )
    expect(api.accountHoldingsControllerCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({
          assetId: 'bitcoin',
          quantity: '0.0012',
        }),
      }),
    )

    await pick('Titres-restaurant')
    await userEvent.type(
      screen.getByLabelText('Solde, Titres-restaurant'),
      '45',
    )
    await pick('Continuer')
    await screen.findByText('Tu as')
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { name: 'Titres-restaurant', type: 'meal_voucher' },
      }),
    )
    expect(api.accountSnapshotsControllerUpsert).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { valueCents: 4_500 } }),
    )
  })
})

describe('the browser’s back in the welcome (#1589)', () => {
  const user = userEvent.setup()
  const title = (name: string | RegExp) =>
    screen.findByRole('heading', { name })

  it('comes back to the first screen from « Taper mon solde »', async () => {
    renderFlow()
    await user.click(
      await screen.findByRole('button', { name: /Taper mon solde/ }),
    )
    await title('Ta banque ?')
    await user.click(screen.getByRole('button', { name: 'Autre banque' }))
    await title('Ton solde aujourd’hui')
    await goBack()
    await title(/Bienvenue,\s*Léa\./)
    expect(browser.history.location.pathname).toBe('/bienvenue')
    // From the first screen, the next back leaves the welcome.
    await goBack()
    expect(browser.history.location.pathname).toBe('/inscription')
  })

  it('comes back from « Ta banque », and « Retour » leaves no entry behind', async () => {
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({ available: true, connections: [] }),
    )
    renderFlow()
    const bank = await screen.findByRole('button', {
      name: /Relier ma banque/,
    })
    await waitFor(() => expect(bank).toBeEnabled())
    await user.click(bank)
    await title('Ta banque')
    await goBack()
    await title(/Bienvenue,\s*Léa\./)

    await user.click(screen.getByRole('button', { name: /Relier ma banque/ }))
    await title('Ta banque')
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await title(/Bienvenue,\s*Léa\./)
    await waitFor(() =>
      expect(browser.history.location.state).not.toHaveProperty('welcomeDepth'),
    )
    await goBack()
    expect(browser.history.location.pathname).toBe('/inscription')
  })

  it('goes one screen back at a time from another account’s balance', async () => {
    renderFlow()
    await screen.findByRole('button', { name: /Déposer un relevé/ })
    await drop()
    await user.click(await screen.findByRole('button', { name: 'Continuer' }))
    await screen.findByText(/^Dépensé (en|au) /)
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByText('Tu as')
    await user.click(screen.getByRole('button', { name: 'Livret' }))
    await title('Livret')
    await user.click(screen.getByRole('button', { name: 'Taper son solde' }))
    await title('Ton solde aujourd’hui')

    await goBack()
    await title('Livret')
    await goBack()
    await screen.findByText('Tu as')
    // « Tu as » holds: its keys decide, the back key does not leave.
    await goBack()
    await screen.findByText('Tu as')
    expect(browser.history.location.pathname).toBe('/bienvenue')
  })

  it('goes back through the cryptos’ own screens, and switches them off again (#1954)', async () => {
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    renderFlow()
    await toBalance()
    await user.type(screen.getByLabelText('Solde, Compte courant'), '10')
    await user.click(screen.getByRole('button', { name: 'Continuer' }))
    await screen.findByText('Tu as')
    await user.click(screen.getByRole('button', { name: 'Crypto' }))
    await title('Elles sont où ?')
    await user.click(screen.getByRole('button', { name: 'Une plateforme' }))
    await user.click(screen.getByRole('button', { name: /^Kraken/ }))
    await user.click(screen.getByRole('button', { name: /^Sur le site/ }))
    await user.click(screen.getByRole('button', { name: 'Suivant' }))

    await goBack()
    await goBack()
    await screen.findByRole('button', { name: /^Sur le site/ })
    await goBack()
    await title(/^Ta plateforme/)
    await goBack()
    await title('Elles sont où ?')
    await goBack()
    await screen.findByText('Tu as')
    expect(browser.history.location.pathname).toBe('/bienvenue')
    for (const [call, enabled] of [true, false].entries())
      expect(api.modulesControllerSwitch).toHaveBeenNthCalledWith(
        call + 1,
        expect.objectContaining({ body: { id: 'crypto', enabled } }),
      )
  })

  it('holds on « Capi lit », where « Continuer » or « Annuler » decides', async () => {
    renderFlow()
    await screen.findByRole('button', { name: /Déposer un relevé/ })
    await drop()
    await screen.findByText('Capi lit 3 mois')
    await goBack()
    expect(screen.getByText('Capi lit 3 mois')).toBeInTheDocument()
    expect(browser.history.location.pathname).toBe('/bienvenue')
    expect(api.importsControllerRemove).not.toHaveBeenCalled()
    expect(entries()).toBe(1)
  })

  describe('the recovery key, its last screen (#1568)', () => {
    const KEY = 'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG-HHHH'
    beforeEach(() => {
      api.userKeysControllerStatus.mockResolvedValue(
        ok({ hasKey: true, unlocked: true, recoveryKey: 'none' }),
      )
      api.userKeysControllerCreateRecoveryKey.mockResolvedValue(
        ok({ recoveryKey: KEY }),
      )
      api.userKeysControllerConfirmRecoveryKey.mockResolvedValue(ok({}))
      sessionStorage.clear()
    })

    it('says why over the blurred code, and « Plus tard » leaves at once', async () => {
      renderFlow()
      await toTheEnd()
      await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
      expect(
        await screen.findByRole('heading', {
          name: /Et si tu oublies ton mot de passe/,
        }),
      ).toBeInTheDocument()
      expect(
        screen.getByText('Avec ce code, tu retrouves tout.'),
      ).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Plus tard' }))
      await waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
      )
      expect(api.userKeysControllerCreateRecoveryKey).not.toHaveBeenCalled()
    })

    it('makes the key, shows it, and leaves once it is typed back', async () => {
      renderFlow()
      await toTheEnd()
      await userEvent.click(screen.getByRole('button', { name: 'Continuer' }))
      await userEvent.click(
        await screen.findByRole('button', { name: 'Créer mon code' }),
      )
      expect(await screen.findByTestId('recovery-key')).toHaveTextContent(
        'AAAABBBB',
      )
      await userEvent.click(
        screen.getByRole('button', { name: 'Je l’ai noté' }),
      )
      await userEvent.type(screen.getByLabelText('Code anti-oubli'), 'nope')
      await userEvent.click(screen.getByRole('button', { name: 'Vérifier' }))
      expect(screen.getByText('Ce n’est pas le bon code.')).toBeInTheDocument()
      expect(navigate).not.toHaveBeenCalled()
      await userEvent.clear(screen.getByLabelText('Code anti-oubli'))
      await userEvent.type(
        screen.getByLabelText('Code anti-oubli'),
        KEY.toLowerCase(),
      )
      await userEvent.click(screen.getByRole('button', { name: 'Vérifier' }))
      await waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
      )
      expect(api.userKeysControllerConfirmRecoveryKey).toHaveBeenCalledTimes(1)
    })

    it('ends on « C’est parti » when the data is closed here', async () => {
      api.userKeysControllerStatus.mockResolvedValue(
        ok({ hasKey: true, unlocked: false, recoveryKey: 'none' }),
      )
      renderFlow()
      await toTheEnd()
      await userEvent.click(screen.getByRole('button', { name: 'C’est parti' }))
      await waitFor(() =>
        expect(navigate).toHaveBeenCalledWith({ to: '/dashboard' }),
      )
    })
  })
})
