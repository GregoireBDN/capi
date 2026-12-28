import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { SecurityPage } from './SecurityPage'

const api = vi.hoisted(() => ({
  userKeysControllerStatus: vi.fn(),
  userKeysControllerUnlock: vi.fn(),
  passkeysControllerList: vi.fn(),
  secondFactorControllerStatus: vi.fn(),
  sessionsControllerList: vi.fn(),
  accessTokensControllerList: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}))

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })
const list = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i) }))

/** Synthetic key states only. */
const KEY = {
  hasKey: true,
  unlocked: true,
  recoveryKey: 'confirmed',
  passkeysProtected: 0,
  passkeysTotal: 2,
}

async function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const rootRoute = createRootRoute()
  const page = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings/security',
    component: () => <SecurityPage email="owner@example.test" />,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ['/settings/security'] }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Sécurité' })
}

beforeAll(() => {
  // Sheet picks its side from a media query.
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })
})

beforeEach(() => {
  vi.clearAllMocks()
  api.userKeysControllerStatus.mockImplementation(() => ok(KEY))
  api.passkeysControllerList.mockImplementation(() => ok(list(2)))
  api.secondFactorControllerStatus.mockImplementation(() =>
    ok({ totp: true, passkeys: 2, recoveryCodesLeft: 8 }),
  )
  api.sessionsControllerList.mockImplementation(() => ok(list(3)))
  api.accessTokensControllerList.mockImplementation(() => ok([]))
})

describe('SecurityPage', () => {
  it('says all is well, then one line per topic with its state as a disc', async () => {
    await renderPage()
    expect(
      await screen.findByRole('region', { name: 'État' }),
    ).toHaveTextContent('Tout est en ordre')
    const disc = (row: string, state: string) =>
      waitFor(() =>
        expect(
          within(
            screen.getByRole('button', {
              name: (name) => name.startsWith(row),
            }),
          ).getByRole('img', { name: state }),
        ).toBeInTheDocument(),
      )
    // Face ID is managed from « Double authentification » only (#1288).
    expect(screen.queryByRole('button', { name: /^Face ID/ })).toBeNull()
    await disc('Double authentification', '3 moyens')
    await disc('Code de secours', 'Gardé')
    await disc('Appareils', '3 appareils')
    // A script's keys live here, whatever « Assistant IA » says (#1053).
    await disc('Scripts', 'Ajouter')
  })

  it('asks to keep the recovery key when it is not kept yet', async () => {
    api.userKeysControllerStatus.mockImplementation(() =>
      ok({ ...KEY, recoveryKey: 'unconfirmed' }),
    )
    await renderPage()
    const hero = await screen.findByRole('region', { name: 'État' })
    await waitFor(() =>
      expect(hero).toHaveTextContent('Code de secours à garder'),
    )
    expect(
      within(hero).getByRole('button', { name: 'Garder mon code' }),
    ).toBeInTheDocument()
  })

  it('opens data closed on this device with the password, from the top card', async () => {
    api.userKeysControllerStatus.mockImplementation(() =>
      ok({ ...KEY, unlocked: false }),
    )
    api.userKeysControllerUnlock.mockImplementation(() => {
      api.userKeysControllerStatus.mockImplementation(() => ok(KEY))
      return ok({ unlocked: true })
    })
    const user = userEvent.setup()
    await renderPage()
    const hero = await screen.findByRole('region', { name: 'État' })
    await waitFor(() => expect(hero).toHaveTextContent('Données fermées ici'))

    await user.click(within(hero).getByRole('button', { name: 'Ouvrir' }))
    const sheet = await screen.findByRole('dialog', {
      name: 'Ouvrir mes données',
    })
    await user.type(
      within(sheet).getByLabelText('Mot de passe', { exact: true }),
      'secret-pw',
    )
    await user.click(within(sheet).getByRole('button', { name: 'Ouvrir' }))

    await waitFor(() =>
      expect(api.userKeysControllerUnlock).toHaveBeenCalledWith({
        body: { password: 'secret-pw' },
        throwOnError: false,
      }),
    )
    await waitFor(() => expect(hero).toHaveTextContent('Tout est en ordre'))
  })
})
