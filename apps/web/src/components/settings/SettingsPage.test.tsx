import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UserDto } from '#/api/types.gen'
import { AI_WORDS, AssistantOff } from '#/test/assistant-off'
import { SettingsPage } from './SettingsPage'

const api = vi.hoisted(() => ({
  userKeysControllerStatus: vi.fn(),
  passkeysControllerList: vi.fn(),
  sessionsControllerList: vi.fn(),
  categoriesControllerList: vi.fn(),
  categorizationRulesControllerList: vi.fn(),
  accessTokensControllerList: vi.fn(),
  oAuthConsentControllerGrants: vi.fn(),
  adminUsersControllerList: vi.fn(),
  contactsControllerList: vi.fn(),
}))
vi.mock('#/api', () => api)

const auth = vi.hoisted(() => ({ logout: vi.fn() }))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => auth }))

/** Synthetic owner and lists only. */
const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Owner Test',
  email: 'owner@example.test',
  theme: 'auto',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
} as UserDto

const ok = <T,>(data: T, status = 200) =>
  Promise.resolve({ data, response: new Response(null, { status }) })
const list = (n: number, extra: object = {}) =>
  Array.from({ length: n }, (_, i) => ({ id: String(i), ...extra }))

/** Matches a link by the start of its name. */
const startsWith = (start: string) => (accessibleName: string) =>
  accessibleName.startsWith(start)

const SECTIONS = [
  ['Compte', '/settings/account'],
  ['Sécurité', '/settings/security'],
  ['Catégories', '/categories'],
  ['Règles', '/rules'],
] as const

async function renderPage(user: UserDto = USER, { assistant = true } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const rootRoute = createRootRoute()
  const page = createRoute({
    getParentRoute: () => rootRoute,
    path: '/settings',
    component: () =>
      assistant ? (
        <SettingsPage user={user} />
      ) : (
        <AssistantOff>
          <SettingsPage user={user} />
        </AssistantOff>
      ),
  })
  const others = [
    ...SECTIONS.map(([, path]) => path),
    '/auth',
    '/settings/users',
    '/settings/appearance',
  ].map((path) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => <p>Écran {path}</p>,
    }),
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren([page, ...others]),
    history: createMemoryHistory({ initialEntries: ['/settings'] }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Réglages' })
  return router
}

beforeEach(() => {
  vi.clearAllMocks()
  api.userKeysControllerStatus.mockImplementation(() =>
    ok({ hasKey: true, unlocked: true, recoveryKey: 'none' }),
  )
  api.passkeysControllerList.mockImplementation(() => ok(list(2)))
  api.sessionsControllerList.mockImplementation(() => ok(list(3)))
  api.categoriesControllerList.mockImplementation(() =>
    ok([
      ...list(24, { archivedAt: null }),
      ...list(2, { archivedAt: '2026-01-01' }),
    ]),
  )
  api.categorizationRulesControllerList.mockImplementation(() => ok(list(57)))
  api.accessTokensControllerList.mockImplementation(() => ok(list(1)))
  api.oAuthConsentControllerGrants.mockImplementation(() => ok([]))
  api.adminUsersControllerList.mockImplementation(() => ok(list(3)))
  api.contactsControllerList.mockImplementation(() => ok([]))
})

describe('SettingsPage', () => {
  it('lists every section, each opening its own screen', async () => {
    await renderPage()

    for (const [name, href] of SECTIONS) {
      expect(
        screen.getByRole('link', { name: startsWith(name) }),
      ).toHaveAttribute('href', href)
    }
  })

  it('groups the settings in blocks, the account on top (#1643)', async () => {
    await renderPage()

    const blocks = screen.getAllByRole('list')
    expect(
      blocks.map((block) => block.getAttribute('aria-label')).slice(0, 4),
    ).toEqual(['Moi', 'Mon Capi', 'Classement', 'Données'])
    expect(
      within(screen.getByRole('list', { name: 'Données' }))
        .getAllByRole('listitem')
        .map((row) => row.textContent.trim()),
    ).toEqual(['Mes données', 'Confidentialité'])
    const account = screen.getByRole('link', { name: startsWith('Compte') })
    expect(account).toHaveTextContent(USER.name)
    expect(account).toHaveTextContent(USER.email)
  })

  it('says what is set now, and what Sécurité waits for', async () => {
    await renderPage()

    expect(
      await screen.findByRole('link', { name: 'Sécurité 1 chose à faire' }),
    ).toHaveAttribute('href', '/settings/security')
    expect(
      screen.getByRole('link', { name: 'Apparence Système' }),
    ).toHaveAttribute('href', '/settings/appearance')
  })

  it('opens a section', async () => {
    const router = await renderPage()

    await userEvent
      .setup()
      .click(screen.getByRole('link', { name: /^Sécurité/ }))

    expect(
      await screen.findByText('Écran /settings/security'),
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/settings/security')
  })

  it('shows no switch and no way to install (#1779), one colour per block', async () => {
    await renderPage()

    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'Modules' })).toBeVisible()
    expect(
      screen.queryByRole('link', { name: 'Installer l’app' }),
    ).not.toBeInTheDocument()
    const moi = screen.getByRole('list', { name: 'Moi' })
    const tiles = [...moi.querySelectorAll('a > span[aria-hidden]')].map(
      (tile) => tile.getAttribute('style'),
    )
    expect(tiles).toHaveLength(3)
    expect(new Set(tiles).size).toBe(1)
  })

  it('signs out on a phone after « Se déconnecter ? » (#714)', async () => {
    auth.logout.mockResolvedValue(undefined)
    const ue = userEvent.setup()
    const router = await renderPage()

    const row = screen.getByRole('button', { name: 'Se déconnecter' })
    expect(row.parentElement).toHaveClass('md:hidden')
    await ue.click(row)
    let confirm = await screen.findByRole('dialog', {
      name: 'Se déconnecter ?',
    })
    await ue.click(within(confirm).getByRole('button', { name: 'Annuler' }))
    expect(auth.logout).not.toHaveBeenCalled()

    await ue.click(screen.getByRole('button', { name: 'Se déconnecter' }))
    confirm = await screen.findByRole('dialog', { name: 'Se déconnecter ?' })
    await ue.click(
      within(confirm).getByRole('button', { name: 'Se déconnecter' }),
    )
    expect(auth.logout).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/auth'))
  })

  it('shows no trace of AI while « Assistant IA » is off (#1053)', async () => {
    await renderPage(USER, { assistant: false })
    expect(document.body.textContent).not.toMatch(AI_WORDS)
  })

  it('gives the admin account its account, security and the users only (#704)', async () => {
    await renderPage({ ...USER, role: 'admin' })

    expect(
      screen.getByRole('link', { name: startsWith('Utilisateurs') }),
    ).toHaveAttribute('href', '/settings/users')
    for (const name of ['Compte', 'Sécurité']) {
      expect(
        screen.getByRole('link', { name: startsWith(name) }),
      ).toBeInTheDocument()
    }
    for (const name of ['Catégories', 'Règles', 'Contacts', 'Mes données']) {
      expect(
        screen.queryByRole('link', { name: startsWith(name) }),
      ).not.toBeInTheDocument()
    }
    // Nothing that reads data is asked for.
    expect(api.categoriesControllerList).not.toHaveBeenCalled()
    expect(api.categorizationRulesControllerList).not.toHaveBeenCalled()
    expect(api.accessTokensControllerList).not.toHaveBeenCalled()
    // Notifications are about money: none for the admin. Signing out stays.
    expect(
      screen.queryByRole('region', { name: 'Notifications' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Se déconnecter' }),
    ).toBeInTheDocument()
  })
})
