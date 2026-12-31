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
  // The code's own screen, drawn elsewhere (`KeyScreen`).
  const code = createRoute({
    getParentRoute: () => rootRoute,
    path: '/code-anti-oubli',
    component: () => <h1>Écran du code</h1>,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([page, code]),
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
  it('asks nothing when all is well: a name a line, one word (#1644)', async () => {
    await renderPage()
    const row = (name: string) => screen.findByRole('button', { name })
    expect(await row('Mot de passe')).toBeVisible()
    expect(await row('Sans mot de passe Activé')).toBeVisible()
    // The codes come from the authenticator app once there is one.
    expect(await row('Code d’une app Activé')).toBeVisible()
    expect(await row('Code anti-oubli Gardé')).toBeVisible()
    expect(await row('Mes appareils 3')).toBeVisible()
    // Claude and the other tools are no matter of security (#1780).
    expect(
      screen.queryByRole('button', { name: 'Outils connectés' }),
    ).toBeNull()
    expect(screen.queryByRole('region', { name: 'À faire' })).toBeNull()
  })

  it('says « Code par e-mail » without an authenticator app', async () => {
    api.secondFactorControllerStatus.mockImplementation(() =>
      ok({ totp: false, passkeys: 0, recoveryCodesLeft: 0 }),
    )
    api.passkeysControllerList.mockImplementation(() => ok([]))
    await renderPage()
    expect(
      await screen.findByRole('button', { name: 'Code par e-mail Activé' }),
    ).toBeVisible()
    await userEvent.click(
      await screen.findByRole('button', { name: 'Sans mot de passe Ajouter' }),
    )
    expect(
      await screen.findByRole('dialog', { name: 'Sans mot de passe' }),
    ).toBeVisible()
  })

  it('asks the one question while no code is kept', async () => {
    api.userKeysControllerStatus.mockImplementation(() =>
      ok({ ...KEY, recoveryKey: 'unconfirmed' }),
    )
    await renderPage()
    const question = await screen.findByRole('region', { name: 'À faire' })
    expect(question).toHaveTextContent('Et si tu oublies ton mot de passe ?')
    expect(
      within(question).getByRole('button', {
        name: 'Créer mon code anti-oubli',
      }),
    ).toBeVisible()
    // Asked once: no line of its own under it.
    expect(
      screen.queryByRole('button', { name: /^Code anti-oubli/ }),
    ).toBeNull()
    // No sheet: the code has its own blue screen.
    await userEvent.click(
      within(question).getByRole('button', {
        name: 'Créer mon code anti-oubli',
      }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Écran du code' }),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).toBeNull()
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
    const hero = await screen.findByRole('region', { name: 'À faire' })
    expect(hero).toHaveTextContent('Ouvrir tes données sur cet appareil ?')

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
    await waitFor(() => expect(hero).not.toBeInTheDocument())
  })
})
