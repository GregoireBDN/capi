import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MODULES, MODULE_IDS } from '@capi/shared/modules'
import type * as Router from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ModulesProvider } from '#/lib/modules'
import { WelcomeFlow } from './WelcomeFlow'

// The demo plays by itself: its gestures have their own test.
vi.mock('#/components/guided-demo', () => ({
  GuidedDemo: (props: { bar: ReactNode; onLeave: () => void }) => (
    <>
      {props.bar}
      <button onClick={props.onLeave}>Passer la démo</button>
    </>
  ),
}))

const api = vi.hoisted(() => ({
  accountHoldingsControllerCreate: vi.fn(),
  accountHoldingsControllerList: vi.fn(),
  accountsControllerCreate: vi.fn(),
  accountsControllerList: vi.fn(),
  accountSnapshotsControllerUpsert: vi.fn(),
  accountsControllerUpdate: vi.fn(),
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

/** The layout: the modules read again once they are chosen. */
function Signed({ children }: { children: ReactNode }) {
  const [on, setOn] = useState<string[]>(
    MODULE_IDS.filter((id) => MODULES[id].defaultOn),
  )
  useEffect(() => {
    api.modulesControllerChoose.mockImplementation(
      ({ body }: { body: { enabled: string[] } }) => {
        setOn(body.enabled)
        return Promise.resolve({ data: {} })
      },
    )
  }, [])
  return (
    <ModulesProvider
      value={MODULE_IDS.map((id) => ({ id, enabled: on.includes(id) }))}
    >
      {children}
    </ModulesProvider>
  )
}

function renderFlow() {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <Signed>
        <WelcomeFlow email="lea@example.test" />
      </Signed>
    </QueryClientProvider>,
  )
}

const pick = (name: string | RegExp) =>
  userEvent.click(screen.getByRole('button', { name }))

/** « On garde quoi ? », card after card, to what is kept. */
async function answerAll(answer: 'Oui' | 'Non' = 'Oui') {
  await screen.findByRole('heading', { name: /On garde quoi/ })
  while (screen.queryByRole('button', { name: answer })) await pick(answer)
}

/** The screen of the accounts: its line « Livret » adds one. */
const atAccounts = () => screen.findByRole('button', { name: 'Livret' })

/** From the start: the demo passed, every card answered, the accounts. */
async function toAccounts(answer: 'Oui' | 'Non' = 'Oui') {
  await userEvent.click(
    await screen.findByRole('button', { name: 'Passer la démo' }),
  )
  await answerAll(answer)
  await pick('Continuer')
  await atAccounts()
}

/** From the start to the three ways of a checking account. */
async function toWays() {
  await toAccounts()
  await pick('Compte courant')
  await atWays()
}
const atWays = () => screen.findByRole('button', { name: /Taper mon solde/ })

const upload = () =>
  userEvent.upload(
    screen.getByLabelText('Relevé à déposer'),
    new File(['Date;Libellé'], 'releve.csv', { type: 'text/csv' }),
  )

/** A statement: from the three ways, its bank, then the file. */
const drop = async (bank: string | RegExp = 'Autre banque') => {
  await pick(/Déposer un relevé/)
  await pick(bank)
  await upload()
}

/** « Taper mon solde », for a bank Capi has no guide for, to the accounts. */
async function typeBalance(amount: string) {
  await pick(/Taper mon solde/)
  await pick('Autre banque')
  await userEvent.type(screen.getByLabelText('Solde, Compte courant'), amount)
  await pick('Continuer')
  await atAccounts()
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
  sessionStorage.clear()
  Object.values(api).forEach((mock) => mock.mockReset())
  navigate.mockReset()
  api.bankConnectionsControllerList.mockResolvedValue(
    ok({ available: false, connections: [] }),
  )
  api.accountsControllerList.mockResolvedValue(ok([]))
  api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-1' }))
  api.accountsControllerUpdate.mockResolvedValue(ok({}))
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

/** From the start to « Demande à ton IA ». */
async function toTheEnd() {
  await toAccounts('Non')
  await pick('Continuer')
  await screen.findByRole('heading', { name: 'Demande à ton IA' })
}

describe('WelcomeFlow (#1536)', () => {
  it('plays the demo first, then asks what is kept, then the accounts', async () => {
    renderFlow()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Passer la démo' }),
    )
    await screen.findByRole('heading', { name: /On garde quoi/ })
    expect(screen.getByRole('list', { name: 'Étape 2 sur 4' })).toBeVisible()
    expect(api.accountsControllerCreate).not.toHaveBeenCalled()
    await answerAll()
    await pick('Continuer')
    expect(
      await screen.findByRole('heading', { name: 'Ajoute tes comptes' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Étape 3 sur 4' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Passer' })).toHaveAttribute(
      'href',
      '/dashboard',
    )
  })

  it('never plays the demo nor asks the choices again once passed', async () => {
    sessionStorage.setItem('capi.welcome.reached', 'needs')
    renderFlow()
    await screen.findByRole('heading', { name: /On garde quoi/ })
    cleanup()
    sessionStorage.setItem('capi.welcome.reached', 'worth')
    renderFlow()
    await atAccounts()
    expect(screen.queryByRole('button', { name: 'Passer la démo' })).toBeNull()
  })

  it('greys « Relier ma banque » with « Bientôt » where no bank can be connected', async () => {
    renderFlow()
    await toWays()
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

  it('shows « Relier ma banque » once a bank can be connected', async () => {
    api.bankConnectionsControllerList.mockResolvedValue(
      ok({ available: true, connections: [] }),
    )
    renderFlow()
    await toWays()
    const bank = await screen.findByRole('button', { name: /Relier ma banque/ })
    await waitFor(() => expect(bank).toBeEnabled())
    expect(bank).not.toHaveTextContent('Bientôt')
  })

  it('writes nothing before « Continuer », then tells the month', async () => {
    renderFlow()
    await toWays()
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
    await atAccounts()
    await pick('Continuer')
    await screen.findByRole('heading', { name: 'Demande à ton IA' })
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
    await toWays()
    await drop()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Annuler' }),
    )
    await atWays()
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
    await toWays()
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
    await toWays()
    await typeBalance('1842,50')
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
    await toWays()
    await pick(/Déposer un relevé/)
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
    await upload()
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
    await toWays()
    await pick(/Taper mon solde/)
    await pick(/^CIC/)
    expect(screen.getByRole('heading', { name: /CIC/ })).toBeInTheDocument()
    await pick('Retour')
    expect(
      screen.getByRole('heading', { name: 'Ta banque ?' }),
    ).toBeInTheDocument()
    await pick('Retour')
    await atWays()
    await pick(/Taper mon solde/)
    await pick(/^CIC/)
    await userEvent.type(screen.getByLabelText('Solde, Compte courant'), '950')
    await pick('Continuer')
    await atAccounts()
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

  it('adds as many accounts as one has from one screen, each one a line', async () => {
    const accounts: {
      id: string
      name: string
      type: string
      balanceCents: number | null
      balanceDate: string | null
      archivedAt: null
      source: string
    }[] = []
    const held = (id: string, type: string, balanceCents: number | null) => ({
      id,
      name: type === 'savings' ? 'Livret' : 'Compte courant',
      type,
      balanceCents,
      balanceDate: balanceCents === null ? null : '2026-11-27',
      archivedAt: null,
      source: 'bank',
    })
    api.accountsControllerList.mockImplementation(() =>
      Promise.resolve(ok([...accounts])),
    )
    const made = (account: (typeof accounts)[number]) =>
      api.accountsControllerCreate.mockImplementation(() => {
        accounts.push(account)
        return Promise.resolve(ok(account))
      })
    renderFlow()
    await toWays()
    made(held('account-1', 'checking', 120_000))
    await typeBalance('1200')
    await screen.findByText('Tu as')

    // A savings account by its balance: the total and its line follow.
    made(held('account-2', 'savings', 250_000))
    await pick('Livret')
    await pick('Taper son solde')
    await userEvent.type(screen.getByLabelText('Solde, Livret'), '2500')
    await pick('Continuer')
    expect(await screen.findByText(/^3\s700\s€$/)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Livret.*Renommer/ }),
    ).toHaveTextContent(/2\s500\s€/)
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
    made(held('account-3', 'checking', null))
    await pick('Compte courant')
    await drop()
    expect(await screen.findByText('Capi lit 3 mois')).toBeInTheDocument()
    expect(api.accountsControllerCreate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: { name: 'Compte courant 2', type: 'checking' },
      }),
    )
    // Dropped: nothing in it, so not listed, and used by the next one.
    await pick('Annuler')
    await atWays()
    await pick('Retour')
    await atAccounts()
    expect(
      screen.getAllByRole('button', { name: /Compte courant.*Renommer/ }),
    ).toHaveLength(1)
    await pick('Compte courant')
    await drop(/^CIC/)
    await screen.findByText('Capi lit 3 mois')
    expect(api.accountsControllerCreate).toHaveBeenCalledTimes(3)
    expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'account-3' },
        body: { institution: 'CIC' },
      }),
    )
    expect(api.importsControllerPreview).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ accountId: 'account-3' }),
      }),
    )
    await pick('Annuler')
    await atWays()
    await pick('Retour')
    await atAccounts()

    // An investment without titles: no statement, its value today.
    api.accountSnapshotsControllerUpsert.mockResolvedValue(ok({}))
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    api.accountsControllerCreate.mockResolvedValue(ok({ id: 'account-4' }))
    await pick('Assurance vie')
    await userEvent.type(screen.getByLabelText('Valeur, Assurance vie'), '8000')
    await pick('Continuer')
    await atAccounts()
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
    api.securitiesSearchControllerSearch.mockResolvedValue(
      ok({ items: [world], nextPage: null }),
    )
    api.positionsControllerGet.mockImplementation(() =>
      Promise.resolve(
        ok({
          lines: [...held],
          totals: { pricedValueCents: held.length * 306_200 },
        }),
      ),
    )
    renderFlow()
    await toAccounts()

    await pick('PEA')
    expect(await screen.findByText('MND · ETF')).toBeInTheDocument()
    expect(screen.queryByLabelText('Valeur, PEA')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled()
    await userEvent.click(
      await screen.findByRole('button', { name: /ETF Monde/ }),
    )
    // Nothing is made before a title is kept, and back shows the search.
    await screen.findByLabelText('Quantité')
    await goBack()
    await userEvent.click(
      await screen.findByRole('button', { name: /ETF Monde/ }),
    )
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

  it('changes the name of an account with a touch', async () => {
    api.accountsControllerList.mockResolvedValue(
      ok([
        {
          id: 'account-1',
          name: 'Compte courant',
          type: 'checking',
          balanceCents: 64_000,
          balanceDate: '2026-11-27',
        },
      ]),
    )
    renderFlow()
    await toAccounts()
    await pick(/Compte courant.*Renommer/)
    const name = await screen.findByLabelText('Nom du compte')
    await userEvent.clear(name)
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeDisabled()
    await userEvent.type(name, 'Compte joint ')
    await pick('Enregistrer')
    await atAccounts()
    expect(api.accountsControllerUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: 'account-1' },
        body: { name: 'Compte joint' },
      }),
    )
  })

  it('offers no investment once « Placements » was refused, until one changes their mind', async () => {
    renderFlow()
    await toAccounts('Non')
    expect(screen.queryByRole('button', { name: 'PEA' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Crypto' })).toBeNull()

    await pick('Retour')
    await screen.findByRole('heading', { name: 'On fait simple' })
    await pick('Suivre tes placements')
    await pick('Continuer')
    expect(await screen.findByRole('button', { name: 'PEA' })).toBeEnabled()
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
    await toAccounts()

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
    await atAccounts()
    // Kept just before: its module is on already.
    expect(api.modulesControllerSwitch).not.toHaveBeenCalled()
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
    await atAccounts()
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

  it('goes one screen back at a time, to the demo, then leaves', async () => {
    renderFlow()
    await toWays()
    await user.click(screen.getByRole('button', { name: /Taper mon solde/ }))
    await title('Ta banque ?')
    await goBack()
    await atWays()
    await goBack()
    await atAccounts()
    await goBack()
    await title(/Tu gardes/)
    await goBack()
    await screen.findByRole('button', { name: 'Passer la démo' })
    expect(browser.history.location.pathname).toBe('/bienvenue')
    await goBack()
    expect(browser.history.location.pathname).toBe('/inscription')
  })

  it('leaves no entry behind after « Retour »', async () => {
    renderFlow()
    await toAccounts()
    await waitFor(() => expect(entries()).toBe(2))
    await user.click(screen.getByRole('button', { name: 'Compte courant' }))
    await atWays()
    await user.click(screen.getByRole('button', { name: 'Retour' }))
    await atAccounts()
    await waitFor(() =>
      expect(browser.history.location.state).toHaveProperty('welcomeDepth', 2),
    )
  })

  it('stays where it was left when the page is loaded again', async () => {
    sessionStorage.setItem('capi.welcome.reached', 'worth')
    browser.history.push('/bienvenue', { welcomeDepth: 1 })
    browser.history.push('/bienvenue', { welcomeDepth: 2 })
    renderFlow()
    await atAccounts()
    expect(browser.history.location.state).toHaveProperty('welcomeDepth', 2)
    await goBack()
    await title(/Tu gardes/)
    expect(browser.history.location.pathname).toBe('/bienvenue')
  })

  it('goes back from a savings account’s balance to its ways, and holds on « Ton mois »', async () => {
    renderFlow()
    await toAccounts()
    await user.click(screen.getByRole('button', { name: 'Livret' }))
    await title('Livret')
    await user.click(screen.getByRole('button', { name: 'Taper son solde' }))
    await title('Ton solde aujourd’hui')
    await goBack()
    await title('Livret')
    await goBack()
    await atAccounts()

    await pick('Compte courant')
    await atWays()
    await drop()
    await user.click(await screen.findByRole('button', { name: 'Continuer' }))
    await screen.findByText(/^Dépensé (en|au) /)
    // Its key decides, the back key does not leave.
    await goBack()
    await screen.findByText(/^Dépensé (en|au) /)
    expect(browser.history.location.pathname).toBe('/bienvenue')
  })

  it('goes back through the cryptos’ own screens (#1954)', async () => {
    api.modulesControllerSwitch.mockResolvedValue(ok({}))
    renderFlow()
    await toAccounts()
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
    await atAccounts()
    expect(browser.history.location.pathname).toBe('/bienvenue')
    expect(api.modulesControllerSwitch).not.toHaveBeenCalled()
  })

  it('holds on « Capi lit », where « Continuer » or « Annuler » decides', async () => {
    renderFlow()
    await toWays()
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
