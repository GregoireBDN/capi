import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@capi/ui'
import { transactionsControllerReviewCount } from '#/api'
import { resetReviewCount, setReviewCount } from '#/lib/review-count'

import { AppSidebar } from './AppSidebar'
import { SIDEBAR_PAGES_STORAGE_KEY } from '#/lib/sidebar-pages'
import { NAV_ITEMS, isNavItemActive, isSettingsPage } from './nav-items'

// What Sécurité waits for, in the list of Réglages, has its own tests.
vi.mock('#/components/data-key', async () => ({
  dataKeyQuery: { queryKey: ['data-key'], queryFn: () => null },
}))
vi.mock('#/api', () => ({
  profileControllerUpdate: vi.fn(),
  transactionsControllerReviewCount: vi.fn(),
}))

const reviewCount = vi.mocked(transactionsControllerReviewCount)

/** A generated-client result carrying `data`. */
function ok<T>(data: T) {
  return Promise.resolve({ data }) as never
}

function reviewCountIs(count: number) {
  reviewCount.mockReturnValue(ok({ count }))
}

beforeEach(() => {
  localStorage.clear()
  resetReviewCount()
  reviewCountIs(0)
})
const auth = vi.hoisted(() => ({ user: null as { role: string } | null }))
beforeEach(() => {
  auth.user = null
})
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ user: auth.user, refresh: vi.fn(), logout: vi.fn() }),
}))

const withCache = (page: ReactNode) => (
  <QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>
)

/** Renders the sidebar inside a real in-memory router at `path`. */
async function renderAt(path: string) {
  return (await renderAtWithRouter(path)).nav
}

async function renderAtWithRouter(
  path: string,
  list = 'Navigation principale',
) {
  const rootRoute = createRootRoute({
    component: () => (
      <SidebarProvider>
        <AppSidebar />
        <Outlet />
      </SidebarProvider>
    ),
  })
  const pages = [
    '/dashboard',
    '/transactions',
    '/transactions/$id',
    '/budget',
    '/month-review',
    '/year-review',
    '/subscriptions',
    '/reserves',
    '/envelopes/$envelopeId',
    '/crypto',
    '/accounts',
    '/accounts/$accountId',
    '/import',
    '/menu',
    '/owed',
    '/categories',
    '/rules',
    '/settings',
    '/settings/security',
    '/settings/users',
  ].map((p) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path: p,
      component: () => null,
    }),
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren(pages),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  // The list of Réglages reads the cache; the pages' badges do without.
  const page = <RouterProvider router={router} />
  render(auth.user?.role === 'user' ? withCache(page) : page)
  const nav = within(await screen.findByRole('navigation', { name: list }))
  return { nav, router }
}

describe('AppSidebar', () => {
  it('gives the admin account Utilisateurs and Réglages only (#704)', async () => {
    auth.user = { role: 'admin' }
    const nav = await renderAt('/settings/users')
    expect(
      nav
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([['Utilisateurs', '/settings/users']])
    expect(nav.getByRole('link', { name: 'Utilisateurs' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    // Réglages stays at the foot, not current on Utilisateurs.
    const settings = screen.getByRole('link', { name: 'Réglages' })
    expect(settings).not.toHaveAttribute('aria-current')
  })

  const links = (nav: { getAllByRole: (role: 'link') => HTMLElement[] }) =>
    nav
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')])

  it('shows six pages then « Menu », without group titles (#1475)', async () => {
    const nav = await renderAt('/dashboard')
    expect(links(nav)).toEqual([
      ['Tableau de bord', '/dashboard'],
      ['Budget', '/budget'],
      ['Opérations', '/transactions'],
      ['Abonnements', '/subscriptions'],
      ['Patrimoine', '/accounts'],
      ['Dépenses partagées', '/owed'],
      ['Menu', '/menu'],
    ])
    expect(nav.queryByRole('group')).toBeNull()
    for (const title of ['Au quotidien', 'Avoirs', 'Outils']) {
      expect(nav.queryByText(title)).toBeNull()
    }
    // Mouvements' « Résumé » left (2026-12-12): no link to it.
    expect(nav.queryByRole('link', { name: 'Mouvements' })).toBeNull()
  })

  it('shows the pages the owner chose, in his order, the dashboard first (#1475)', async () => {
    localStorage.setItem(
      SIDEBAR_PAGES_STORAGE_KEY,
      JSON.stringify({
        bar: ['/month-review', '/budget'],
        menu: NAV_ITEMS.map((item) => item.to).filter(
          (to) => to !== '/month-review' && to !== '/budget',
        ),
      }),
    )
    const nav = await renderAt('/dashboard')
    expect(links(nav)).toEqual([
      ['Tableau de bord', '/dashboard'],
      ['Bilans', '/month-review'],
      ['Budget', '/budget'],
      ['Menu', '/menu'],
    ])
  })

  it.each(['/menu', '/reserves', '/import'])(
    'highlights « Menu » alone on %s, a page out of the sidebar (#1475)',
    async (path) => {
      const nav = await renderAt(path)
      const current = nav
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
      expect(current).toEqual([nav.getByRole('link', { name: 'Menu' })])
    },
  )

  it('ends with Réglages, outside the pages: no account nor sign-out (#386)', async () => {
    const nav = await renderAt('/dashboard')

    const settings = screen.getByRole('link', { name: 'Réglages' })
    expect(settings).toHaveAttribute('href', '/settings')
    expect(nav.queryByRole('link', { name: 'Réglages' })).toBeNull()
    for (const to of ['/categories', '/rules', '/profile']) {
      expect(document.querySelectorAll(`a[href="${to}"]`)).toHaveLength(0)
    }
    expect(
      screen.queryByRole('button', { name: 'Se déconnecter' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Owner Test')).not.toBeInTheDocument()
  })

  it.each([
    ['/categories', 'Catégories'],
    ['/rules', 'Règles'],
    ['/settings', 'Compte'],
    ['/settings/security', 'Sécurité'],
  ])('gives its place to the list of Réglages on %s', async (path, name) => {
    auth.user = { role: 'user' }
    const { nav } = await renderAtWithRouter(path, 'Réglages')
    const current = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current).toEqual([nav.getByRole('link', { name })])
    expect(
      screen.queryByRole('navigation', { name: 'Navigation principale' }),
    ).toBeNull()
  })

  it('goes back from Réglages to the page left for it', async () => {
    auth.user = { role: 'user' }
    const { router } = await renderAtWithRouter('/budget?month=2026-11')
    await act(() => router.navigate({ to: '/categories' }))
    await userEvent.click(
      screen.getByRole('link', { name: 'Quitter les Réglages' }),
    )
    expect(router.state.location.href).toBe('/budget?month=2026-11')
  })

  it('highlights only the item of the current page', async () => {
    const nav = await renderAt('/budget')

    const active = nav.getByRole('link', { name: 'Budget' })
    expect(active).toHaveAttribute('aria-current', 'page')
    expect(active).toHaveAttribute('data-active', 'true')

    for (const link of nav
      .getAllByRole('link')
      .filter((entry) => entry.textContent !== 'Budget')) {
      expect(link).not.toHaveAttribute('aria-current')
      expect(link).not.toHaveAttribute('data-active')
    }
  })

  it.each([
    '/accounts',
    '/accounts/00000000-0000-0000-0000-000000000002',
    '/crypto',
  ])('highlights "Patrimoine" alone on %s (#713)', async (path) => {
    const nav = await renderAt(path)
    const current = nav
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current).toEqual([nav.getByRole('link', { name: 'Patrimoine' })])
  })

  it.each(['/reserves', '/envelopes/00000000-0000-0000-0000-000000000003'])(
    'highlights "Réserves" alone on %s (#996)',
    async (path) => {
      localStorage.setItem(
        SIDEBAR_PAGES_STORAGE_KEY,
        '{"bar":["/reserves"],"menu":[]}',
      )
      const nav = await renderAt(path)
      const current = nav
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
      expect(current).toEqual([nav.getByRole('link', { name: 'Réserves' })])
    },
  )

  it.each(['/transactions', '/transactions/42'])(
    'highlights "Opérations" alone on %s',
    async (path) => {
      const nav = await renderAt(path)
      const current = nav
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
      expect(current).toEqual([nav.getByRole('link', { name: 'Opérations' })])
    },
  )

  it('highlights "Abonnements" alone on its page, out of Budget (#942)', async () => {
    const nav = await renderAt('/subscriptions')
    const current = nav
      .getAllByRole('link')
      .filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current).toEqual([nav.getByRole('link', { name: 'Abonnements' })])
  })

  it.each(['/month-review', '/year-review'])(
    'highlights "Bilans" alone on %s, one of its two tabs (#712)',
    async (path) => {
      localStorage.setItem(
        SIDEBAR_PAGES_STORAGE_KEY,
        '{"bar":["/month-review"],"menu":[]}',
      )
      const nav = await renderAt(path)
      const current = nav
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
      expect(current).toEqual([nav.getByRole('link', { name: 'Bilans' })])
    },
  )

  it('carries the month from Opérations to Budget', async () => {
    const nav = await renderAt('/transactions?month=2026-09')
    expect(nav.getByRole('link', { name: 'Budget' })).toHaveAttribute(
      'href',
      '/budget?month=2026-09',
    )
  })

  it('shows the number to review on « Opérations », opening the filter (#322)', async () => {
    reviewCountIs(7)
    const { nav, router } = await renderAtWithRouter('/dashboard')

    const badge = await nav.findByTestId('nav-badge-/transactions')
    expect(badge).toHaveAccessibleName('7 opérations à revoir')
    expect(reviewCount).toHaveBeenCalled()
    // No « À revoir » entry any more; the item keeps its own link.
    expect(
      nav.queryByRole('link', { name: 'À revoir' }),
    ).not.toBeInTheDocument()
    expect(nav.getByRole('link', { name: 'Opérations' })).toHaveAttribute(
      'href',
      '/transactions',
    )

    await userEvent.click(
      nav.getByRole('link', { name: '7 opérations à revoir' }),
    )
    await vi.waitFor(() =>
      expect(router.state.location.pathname).toBe('/transactions'),
    )
    expect(router.state.location.search).toEqual({
      review: true,
      month: 'all',
    })
  })

  it('updates the badge when the queue changes and hides it when empty', async () => {
    reviewCountIs(2)
    const nav = await renderAt('/transactions')
    expect(await nav.findByTestId('nav-badge-/transactions')).toHaveTextContent(
      '2',
    )

    act(() => setReviewCount(1))
    expect(nav.getByTestId('nav-badge-/transactions')).toHaveAccessibleName(
      '1 opération à revoir',
    )
    act(() => setReviewCount(0))
    expect(nav.queryByTestId('nav-badge-/transactions')).not.toBeInTheDocument()
  })
})

describe('isNavItemActive', () => {
  it('matches the page itself and nested pages only', () => {
    expect(isNavItemActive('/budget', '/budget')).toBe(true)
    expect(isNavItemActive('/budget/2026-11', '/budget')).toBe(true)
    expect(isNavItemActive('/budgets', '/budget')).toBe(false)
    expect(isNavItemActive('/dashboard', '/budget')).toBe(false)
  })
})

describe('isSettingsPage', () => {
  it('matches every settings page', () => {
    for (const to of [
      '/settings',
      '/settings/account',
      '/settings/security',
      '/settings/access',
      '/settings/danger',
      '/categories',
      '/rules',
    ])
      expect(isSettingsPage(to)).toBe(true)
    expect(isSettingsPage('/dashboard')).toBe(false)
    expect(isSettingsPage('/settingsx')).toBe(false)
  })
})
