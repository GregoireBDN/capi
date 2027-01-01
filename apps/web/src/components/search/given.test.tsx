import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import {
  act,
  cleanup,
  createEvent,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ModuleStateDto } from '#/api/types.gen'
import { ModulesProvider } from '#/lib/modules'
import { setSearchOpen } from '#/lib/search-open'
import { SearchPanel } from './SearchPanel'

const api = vi.hoisted(() => ({
  accountsControllerList: vi.fn(),
  importsControllerList: vi.fn(),
  importsControllerIdentify: vi.fn(),
  importsControllerPreview: vi.fn(),
  importProfilesControllerInspect: vi.fn(),
  payslipsControllerRead: vi.fn(),
  documentsControllerFile: vi.fn(),
  assistantControllerAsk: vi.fn(),
  transactionsControllerList: vi.fn(),
  accessTokensControllerList: vi.fn(),
  oAuthConsentControllerGrants: vi.fn(),
}))
vi.mock('#/api', async (original) => ({
  ...(await original<object>()),
  ...api,
}))
vi.mock('#/api/sdk.gen', async (original) => ({
  ...(await original<object>()),
  ...api,
}))
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ user: { testerSince: null } }),
}))
vi.mock('#/components/documents/PdfViewer', () => ({
  PdfCover: () => null,
  PdfViewer: () => null,
}))
vi.mock('./entries', async (original) => ({
  ...(await original<object>()),
  useSearchEntries: () => [],
}))

const ok = (data: unknown) => ({ data, response: new Response(null) })
const fail = (status: number) => ({
  error: { message: 'no' },
  response: new Response(null, { status }),
})
const MB = 1024 * 1024
function pdf(name: string, size = 1): File {
  const file = new File(['%PDF'], name, { type: 'application/pdf' })
  Object.defineProperty(file, 'size', { value: size })
  return file
}

/** What the API says of each, by its name. */
const KNOWN: Record<string, object> = {
  'Relevé octobre.pdf': {
    kind: 'bank_statement',
    statements: [
      {
        index: 0,
        accountKind: 'checking',
        accountId: 'courant',
        matchedBy: 'number',
        periodEnd: '2026-10-31',
        rowCount: 24,
      },
    ],
  },
  'Facture.pdf': {
    kind: 'unknown',
    receipt: { amountCents: 42_800, day: '2026-10-14' },
    statements: [],
  },
  'Secret.pdf': { kind: 'unknown', locked: true, statements: [] },
}

async function openPanel(modules: Partial<ModuleStateDto>[] = []) {
  const root = createRootRoute({
    component: () => (
      <ModulesProvider value={modules as ModuleStateDto[]}>
        <SearchPanel />
        <Outlet />
      </ModulesProvider>
    ),
  })
  const router = createRouter({
    routeTree: root.addChildren(
      [
        '/dashboard',
        '/import',
        '/import/documents',
        '/import/filing',
        '/assistants',
      ].map((path) => createRoute({ getParentRoute: () => root, path })),
    ),
    history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
  })
  await router.load()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  )
  act(() => setSearchOpen(true))
  const panel = within(await screen.findByRole('dialog'))
  const give = (...files: File[]) =>
    userEvent.upload(panel.getByLabelText('Donner un fichier'), files, {
      // A computer's picker hands over anything once asked to.
      applyAccept: false,
    })
  const path = () => router.state.location.pathname
  return { panel, give, path }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  api.accountsControllerList.mockResolvedValue(
    ok([
      {
        id: 'courant',
        name: 'Compte test',
        type: 'checking',
        institution: 'CIC',
        balanceOnly: false,
        archivedAt: null,
      },
    ]),
  )
  api.importsControllerList.mockResolvedValue(ok([]))
  api.transactionsControllerList.mockResolvedValue(ok({ items: [] }))
  api.accessTokensControllerList.mockResolvedValue(ok([]))
  api.oAuthConsentControllerGrants.mockResolvedValue(ok([]))
  api.importsControllerIdentify.mockImplementation(
    ({ body }: { body: { file: File } }) =>
      Promise.resolve(
        ok(KNOWN[body.file.name] ?? { kind: 'unknown', statements: [] }),
      ),
  )
})
afterEach(() => {
  act(() => setSearchOpen(false))
  cleanup()
  vi.unstubAllGlobals()
})

it('says what a statement is, then files it: looked at once, nothing sent', async () => {
  const { panel, give, path } = await openPanel()
  await give(pdf('Relevé octobre.pdf'))

  const talk = within(panel.getByRole('log'))
  expect(talk.getByText('Relevé octobre')).toBeTruthy()
  expect(await talk.findByText('24 opérations')).toBeTruthy()
  expect(talk.getByText('Octobre · Compte test')).toBeTruthy()
  await userEvent.click(talk.getByRole('button', { name: 'Ranger' }))

  await vi.waitFor(() => expect(path()).toBe('/import/filing'))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(api.importsControllerIdentify).toHaveBeenCalledOnce()
  // Its preview is never skipped, and no question goes with it.
  for (const call of [
    api.importsControllerPreview,
    api.documentsControllerFile,
    api.assistantControllerAsk,
  ])
    expect(call).not.toHaveBeenCalled()
})

it('a few at once: a row each, the one for Claude in its own bubble', async () => {
  const { panel, give, path } = await openPanel([
    { id: 'assistant', enabled: true },
  ])
  await give(
    pdf('Relevé octobre.pdf'),
    pdf('Facture.pdf'),
    new File(['x'], 'IMG_2041.jpg', { type: 'image/jpeg' }),
    pdf('Secret.pdf'),
    pdf('Bail.pdf'),
  )
  const talk = within(panel.getByRole('log'))
  // The user's bubble: a line each.
  const [mine] = talk.getAllByRole('list')
  expect(
    within(mine)
      .getAllByRole('listitem')
      .map((row) => row.textContent),
  ).toEqual(['Relevé octobre', 'Facture', 'Photo', 'Secret', 'Bail'])
  expect(
    await talk.findByText('Claude sait lire ce fichier, pas Capi'),
  ).toBeTruthy()
  const [, rows] = talk.getAllByRole('list')
  expect(
    within(rows)
      .getAllByRole('listitem')
      .map((row) => row.textContent.replace(/\s/g, ' ')),
  ).toEqual([
    'Relevé CICOctobre',
    'Justificatif428,00 €',
    'Justificatif',
    'SecretProtégé par un mot de passe',
  ])
  // A photo is never sent to be read.
  expect(api.importsControllerIdentify).toHaveBeenCalledTimes(4)
  await userEvent.click(talk.getByRole('button', { name: 'Ranger les 3' }))
  await vi.waitFor(() => expect(path()).toBe('/import/documents'))
})

it('hands over what it cannot read, its name kept to itself', async () => {
  api.accessTokensControllerList.mockResolvedValue(
    ok([
      {
        id: 'claude',
        name: 'Claude',
        scope: 'read',
        createdAt: '2026-10-01T08:00:00.000Z',
        expiresAt: '2099-01-01T08:00:00.000Z',
        lastUsedAt: null,
        expired: false,
        skillVersion: null,
      },
    ]),
  )
  const { panel, give } = await openPanel()
  await give(pdf('Bail Dupont.pdf'))
  const open = await panel.findByRole('link', { name: 'Ouvrir Claude' })
  expect(panel.getByText('Y ajouter ce fichier')).toBeTruthy()
  const href = decodeURIComponent(open.getAttribute('href') ?? '')
  expect(href).toMatch(/^https:\/\/claude\.ai\/new\?q=Capi ne sait pas lire/)
  expect(href).not.toMatch(/Bail|Dupont/)
  expect(
    panel.getByRole('button', { name: 'Le garder dans Capi' }),
  ).toBeTruthy()
})

it('never names an assistant while « Assistant IA » is off', async () => {
  const { panel, give } = await openPanel([{ id: 'assistant', enabled: false }])
  await give(pdf('Bail.pdf'))
  expect(await panel.findByText('Capi ne sait pas le lire')).toBeTruthy()
  expect(panel.queryByText(/Claude|ChatGPT/)).toBeNull()
  expect(
    panel.getByRole('button', { name: 'Le garder dans Capi' }),
  ).toBeTruthy()
})

it('refuses what the import refuses, without sending it', async () => {
  const { panel, give } = await openPanel()
  await give(pdf('Trop.pdf', 11 * MB))
  expect(await panel.findByText('Plus de 10 Mo')).toBeTruthy()
  expect(panel.queryByRole('button', { name: /^Ranger/ })).toBeNull()
  // A format nothing takes: not even kept, for an assistant only.
  await give(new File(['x'], 'Comptes.xlsx'))
  expect(
    await panel.findByText('Claude sait lire ce fichier, pas Capi'),
  ).toBeTruthy()
  expect(
    panel.queryByRole('button', { name: 'Le garder dans Capi' }),
  ).toBeNull()
  expect(api.importsControllerIdentify).not.toHaveBeenCalled()
})

it('asks again when the API gave no answer', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 500 })
  try {
    api.importsControllerIdentify.mockResolvedValue(fail(500))
    const { panel, give } = await openPanel()
    await give(pdf('Relevé octobre.pdf'))
    const again = await panel.findByRole(
      'button',
      { name: 'Réessayer' },
      {
        timeout: 8000,
      },
    )
    api.importsControllerIdentify.mockResolvedValue(
      ok(KNOWN['Relevé octobre.pdf']),
    )
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(again)
    expect(await panel.findByText('24 opérations')).toBeTruthy()
  } finally {
    vi.useRealTimers()
  }
})

it('takes files dropped on the window, and nothing else dragged', async () => {
  const { panel } = await openPanel()
  const files = [pdf('Relevé octobre.pdf')]
  fireEvent.dragOver(document.body, { dataTransfer: { types: ['text/plain'] } })
  expect(panel.queryByText('Déposez vos fichiers')).toBeNull()

  const dataTransfer = { types: ['Files'], files }
  const over = createEvent.dragOver(document.body, { dataTransfer })
  fireEvent(document.body, over)
  // Else the browser opens the file in Capi's place.
  expect(over.defaultPrevented).toBe(true)
  expect(panel.getByText('Déposez vos fichiers')).toBeTruthy()
  fireEvent.drop(document.body, { dataTransfer })
  expect(panel.queryByText('Déposez vos fichiers')).toBeNull()
  expect(await panel.findByText('24 opérations')).toBeTruthy()
})
