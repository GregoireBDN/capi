import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider, TooltipProvider } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { SettingsNav } from './SettingsNav'

const api = vi.hoisted(() => ({ userKeysControllerStatus: vi.fn() }))
vi.mock('#/api', () => api)

const keyIs = (recoveryKey: 'none' | 'confirmed') =>
  api.userKeysControllerStatus.mockResolvedValue({
    data: { hasKey: true, unlocked: true, recoveryKey },
    response: new Response(null, { status: 200 }),
  })

async function renderNav(pathname: string, role: UserDto['role'] = 'user') {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <TooltipProvider>
          <SidebarProvider>
            <SettingsNav
              user={{ role }}
              pathname={pathname}
              back={{ to: '/budget', search: { month: '2026-11' } }}
            />
          </SidebarProvider>
        </TooltipProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return screen.findByRole('navigation', { name: 'Réglages' })
}

const current = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .filter((link) => link.getAttribute('aria-current') === 'page')
    .map((link) => link.textContent)

beforeEach(() => {
  vi.clearAllMocks()
  keyIs('confirmed')
})

describe('SettingsNav', () => {
  it('lists every setting and marks the open one', async () => {
    const nav = await renderNav('/categories')
    expect(current(nav)).toEqual(['Catégories'])
    for (const name of ['Compte', 'Sécurité', 'Modules', 'Confidentialité'])
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
  })

  it.each(['/settings', '/settings/account', '/settings/danger'])(
    'marks Compte on %s',
    async (pathname) => {
      expect(current(await renderNav(pathname))).toEqual(['Compte'])
    },
  )

  it('goes back to the page left for it, as it was', async () => {
    await renderNav('/categories')
    expect(
      screen.getByRole('link', { name: 'Quitter les Réglages' }),
    ).toHaveAttribute('href', '/budget?month=2026-11')
  })

  it('marks Sécurité while a code is still to keep', async () => {
    keyIs('none')
    const nav = await renderNav('/settings')
    expect(
      await within(nav).findByRole('link', {
        name: 'Sécurité 1 chose à faire',
      }),
    ).toBeInTheDocument()
  })

  it('leaves the admin account what it has (#704)', async () => {
    const nav = await renderNav('/settings', 'admin')
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Compte', 'Sécurité', 'Apparence', 'Utilisateurs'])
  })
})
