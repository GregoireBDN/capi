import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { PlusIcon, UploadIcon } from 'lucide-react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SidebarInset, SidebarProvider } from '@capi/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { MonthNavigator } from '#/components/month/MonthNavigator'
import { MonthToolbar } from '#/components/month/MonthToolbar'
import { transactionsControllerReviewCount } from '#/api'
import type { UserDto } from '#/api/types.gen'
import { AppEnvironmentProvider } from '#/lib/app-environment'
import type { AppEnvironment } from '#/lib/app-environment'
import { resetReviewCount } from '#/lib/review-count'
import { parseSidebarOpen } from '#/lib/sidebar-state'

import { AppSidebar } from '#/components/app-nav/AppSidebar'
import { AppHeader } from '#/components/app-nav/AppHeader'
import { EnvironmentStrip } from './EnvironmentBadge'
import { AppTabBar } from '#/components/app-nav/AppTabBar'
import { MonthBarSlot } from '#/components/app-nav/MonthBarSlot'
import { PageHeader } from './PageHeader'
import { PageActionsSlotProvider } from './page-actions'
import type { PageAction } from './page-actions'

vi.mock('#/api', () => ({
  profileControllerUpdate: vi.fn(),
  transactionsControllerReviewCount: vi.fn(),
  coverageControllerCoverage: vi.fn(() =>
    Promise.resolve({
      data: {
        dataUntil: '2026-11-03',
        currentMonth: '2026-11',
        defaultMonth: '2026-11',
        months: ['2026-10', '2026-11'],
      },
    }),
  ),
}))
const auth = vi.hoisted(() => ({ user: null as { role: string } | null }))
beforeEach(() => {
  auth.user = null
})
vi.mock('#/lib/auth-context', () => ({
  useAuth: () => ({ user: auth.user, refresh: vi.fn(), logout: vi.fn() }),
}))

const user = {
  id: '00000000-0000-0000-0000-000000000001',
  name: 'Owner Test',
  email: 'owner@example.test',
} as UserDto

function clearSidebarCookie() {
  document.cookie = 'sidebar_state=; path=/; max-age=0'
}

beforeEach(() => {
  resetReviewCount()
  vi.mocked(transactionsControllerReviewCount).mockReturnValue(
    Promise.resolve({ data: { count: 0 } }) as never,
  )
  clearSidebarCookie()
})
afterEach(clearSidebarCookie)

/** The authenticated shell as `routes/_app.tsx` builds it. */
async function renderShell(
  defaultOpen: boolean,
  actions: PageAction[] = [],
  environment: AppEnvironment = 'production',
) {
  const rootRoute = createRootRoute({
    component: () => (
      <AppEnvironmentProvider value={environment}>
        <SidebarProvider defaultOpen={defaultOpen} className="flex-col">
          <PageActionsSlotProvider>
            <EnvironmentStrip environment={environment} />
            <AppHeader user={user} />
            <div className="flex">
              <AppSidebar />
              <SidebarInset id="main-content">
                <MonthBarSlot />
                <Outlet />
              </SidebarInset>
            </div>
            <AppTabBar />
          </PageActionsSlotProvider>
        </SidebarProvider>
      </AppEnvironmentProvider>
    ),
  })
  const dashboard = createRoute({
    getParentRoute: () => rootRoute,
    path: '/dashboard',
    component: () => <PageHeader title="Tableau de bord" actions={actions} />,
  })
  const transactions = createRoute({
    getParentRoute: () => rootRoute,
    path: '/transactions',
    component: () => <PageHeader title="Opérations" />,
  })
  const budget = createRoute({
    getParentRoute: () => rootRoute,
    path: '/budget',
    staticData: { monthBar: true },
    component: MonthPageLike,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([dashboard, transactions, budget]),
    history: createMemoryHistory({ initialEntries: ['/dashboard'] }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  await screen.findByRole('heading', { name: 'Tableau de bord' })
  return router
}

/** A month page: its month and filters. */
function MonthPageLike() {
  const [month, setMonth] = useState('2026-11')
  return (
    <>
      <PageHeader title="Budget" />
      <MonthToolbar
        navigator={<MonthNavigator month={month} onMonthChange={setMonth} />}
        filters={() => <select aria-label="Compte" />}
      />
    </>
  )
}

/** The fixed sidebar column (≥ md). */
function sidebar() {
  const element = document.querySelector('[data-slot=sidebar]')
  if (!element) throw new Error('No sidebar')
  return element
}

/** The column's box, which carries the environment's colours (#932). */
function column() {
  return sidebar().querySelector('[data-slot=sidebar-container]')
}

function stripOf() {
  const element = document.querySelector('[data-env-strip]')
  if (!element) throw new Error('No environment strip')
  return element
}

function header() {
  const element = document.querySelector('[data-app-header]')
  if (!element) throw new Error('No header')
  return element as HTMLElement
}

/** The wordmark's dark-mode image (#464), if `container` has one. */
function lightWordmark(container: Element) {
  return container.querySelector('img[src="/brand/capi-nom-clair.svg"]')
}

/** Synthetic queue size for the « À revoir » counter. */
function reviewQueue(count: number) {
  vi.mocked(transactionsControllerReviewCount).mockReturnValue(
    Promise.resolve({ data: { count } }) as never,
  )
}

describe('App shell sidebar (≥ md)', () => {
  it('shows the header above the full sidebar by default (#386)', async () => {
    await renderShell(true)

    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
    expect(header()).not.toHaveClass('md:hidden')
    expect(header().tagName).toBe('HEADER')
    // The column folds from its own foot, not from the header (#386).
    expect(
      within(sidebar() as HTMLElement).getByRole('button', {
        name: 'Réduire le menu',
      }),
    ).toHaveAttribute('aria-expanded', 'true')
    // No ☰: phones navigate with the tab bar (#709).
    expect(
      within(header()).queryByRole('button', { name: /le menu$/ }),
    ).toBeNull()
    // Logo and account in the header.
    expect(
      within(header()).getByRole('link', { name: 'Capi' }),
    ).toHaveAttribute('href', '/dashboard')
    // No search: Opérations has its own (#386).
    expect(within(header()).queryByRole('searchbox')).not.toBeInTheDocument()
    // No permanent quick entry, and no menu on a page without actions.
    expect(
      within(header()).queryByRole('button', { name: /Ajouter/ }),
    ).toBeNull()
    expect(
      within(header()).queryByRole('button', { name: 'Actions de la page' }),
    ).toBeNull()
    // The avatar from `md` up only: a phone signs out in Réglages (#714).
    const account = within(header()).getByRole('button', {
      name: 'Compte, Owner Test',
    })
    expect(account.parentElement).toHaveClass('max-md:hidden')
  })

  it('names staging in an emerald strip, the mark beside the name (#454, #932)', async () => {
    await renderShell(true, [], 'staging')
    const strip = stripOf()
    expect(strip).toHaveTextContent('Staging')
    expect(strip).toHaveAttribute('data-environment', 'staging')
    // Header and column keep their usual look (#932).
    expect(header()).not.toHaveClass('env-banner')
    expect(column()).not.toHaveClass('env-banner')
    const badge = within(header()).getByTestId('environment-badge')
    expect(badge).toHaveAttribute('data-environment', 'staging')
    expect(badge).toHaveTextContent('Staging')
    expect(lightWordmark(header())).not.toBeNull()
  })

  it('names a local server in a violet strip (#581, #932)', async () => {
    await renderShell(true, [], 'local')
    const strip = stripOf()
    expect(strip).toHaveTextContent('Développement')
    expect(strip).toHaveAttribute('data-environment', 'local')
    expect(header()).not.toHaveClass('env-banner')
    const badge = within(header()).getByTestId('environment-badge')
    expect(badge).toHaveAttribute('data-environment', 'local')
    expect(badge).toHaveTextContent('Local')
  })

  it('looks as it always did on production: the name alone (#454, #581)', async () => {
    await renderShell(true)
    expect(document.querySelector('[data-env-strip]')).toBeNull()
    expect(screen.queryByTestId('environment-badge')).not.toBeInTheDocument()
    // The light wordmark for dark mode (#464).
    expect(lightWordmark(header())).not.toBeNull()
  })

  it('opens with a skip link to the page', async () => {
    await renderShell(true)

    const skip = within(header()).getByRole('link', {
      name: 'Aller au contenu',
    })
    expect(skip).toHaveAttribute('href', '#main-content')
    expect(document.getElementById('main-content')?.tagName).toBe('MAIN')
  })

  it('keeps a dot on Opérations for the transactions to review while folded (#393)', async () => {
    reviewQueue(4)
    await renderShell(false)

    const dot = await screen.findByTestId('nav-review-dot')
    expect(dot).toHaveClass('group-data-[collapsible=icon]:block')
    expect(dot.closest('li')).toContainElement(
      within(sidebar() as HTMLElement).getByRole('link', {
        name: 'Opérations',
      }),
    )
  })

  it('puts Réglages, then the fold row on its own, at the sidebar’s foot (#386, #932)', async () => {
    await renderShell(true)

    const settings = within(sidebar() as HTMLElement).getByRole('link', {
      name: 'Réglages',
    })
    expect(settings).toHaveAttribute('href', '/settings')
    // After the pages, and the only link to the settings.
    expect(
      screen
        .getByRole('link', { name: 'Relevés' })
        .compareDocumentPosition(settings) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(document.querySelectorAll('a[href="/settings"]')).toHaveLength(1)
    const fold = screen.getByRole('button', { name: 'Réduire le menu' })
    expect(
      settings.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // A row of its own, last, with its words (#932).
    const settingsRow = settings.closest('li')
    const foldRow = fold.closest('li')
    expect(foldRow).not.toBe(settingsRow)
    expect(foldRow?.nextElementSibling).toBeNull()
    expect(fold).toHaveTextContent('Réduire le menu')
  })

  it('folds down to its icons and back from the sidebar’s foot', async () => {
    const ue = userEvent.setup()
    await renderShell(true)

    const fold = screen.getByRole('button', { name: 'Réduire le menu' })
    await ue.click(fold)

    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar()).toHaveAttribute('data-collapsible', 'icon')
    // Still on screen: the pages stay reachable.
    expect(
      within(sidebar() as HTMLElement).getByRole('link', { name: 'Budget' }),
    ).toBeInTheDocument()
    // The same control, which keeps the focus, unfolds it.
    expect(fold).toHaveAccessibleName('Agrandir le menu')
    expect(fold).toHaveAttribute('aria-expanded', 'false')
    expect(fold).toHaveFocus()
    expect(parseSidebarOpen(document.cookie)).toBe(false)

    await ue.click(fold)
    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
    expect(fold).toHaveAccessibleName('Réduire le menu')
    expect(parseSidebarOpen(document.cookie)).toBe(true)
  })

  it('toggles with Ctrl+B', async () => {
    await renderShell(true)

    act(() => {
      fireEvent.keyDown(window, { key: 'b', ctrlKey: true })
    })
    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')

    act(() => {
      fireEvent.keyDown(window, { key: 'b', metaKey: true })
    })
    expect(sidebar()).toHaveAttribute('data-state', 'expanded')
  })

  it('renders folded from the first render when it was folded before', async () => {
    document.cookie = 'sidebar_state=false; path=/'

    await renderShell(parseSidebarOpen(document.cookie))

    expect(sidebar()).toHaveAttribute('data-state', 'collapsed')
    expect(sidebar()).toHaveAttribute('data-collapsible', 'icon')
    expect(
      screen.getByRole('button', { name: 'Agrandir le menu' }),
    ).toBeInTheDocument()
  })
})

describe('App shell sidebar (< md)', () => {
  beforeEach(() => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query.includes('max-width'),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }) as unknown as MediaQueryList,
    )
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('navigates with the tab bar: no ☰, no sheet, no sidebar (#709)', async () => {
    reviewQueue(12)
    await renderShell(false)
    expect(
      screen.queryByRole('button', { name: /le menu$/ }),
    ).not.toBeInTheDocument()
    expect(document.querySelector('[data-slot=sidebar]')).toBeNull()

    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    const links = within(bar).getAllByRole('link')
    // Icons alone, each named for screen readers (2026-12-05).
    expect(links.map((link) => link.textContent)).toEqual([
      'Accueil',
      'Budget',
      expect.stringMatching(/Opérations$/),
      'Menu',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/dashboard',
      '/budget',
      '/transactions',
      '/menu',
    ])
    // The + adds, it does not navigate.
    expect(
      within(bar).getByRole('button', { name: 'Ajouter' }),
    ).toBeInTheDocument()
    // Accueil is current on the dashboard.
    expect(links[0]).toHaveAttribute('aria-current', 'page')
    // The « À revoir » count sits beside Opérations' icon, off its arrows.
    expect(await within(links[2]).findByText('12')).toBeInTheDocument()
  })

  it('gives the admin account Utilisateurs and Réglages, nothing to add (#704)', async () => {
    auth.user = { role: 'admin' }
    await renderShell(false)

    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Utilisateurs', '/settings/users'],
      ['Réglages', '/settings'],
    ])
    expect(
      within(bar).queryByRole('button', { name: 'Ajouter' }),
    ).not.toBeInTheDocument()
  })

  it('adds an expense from the +, its kind switch on top (#1242)', async () => {
    const ue = userEvent.setup()
    await renderShell(false)
    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    await ue.click(within(bar).getByRole('button', { name: 'Ajouter' }))
    const sheet = await screen.findByRole('dialog', {
      name: 'Ajouter une dépense',
    })
    const kinds = within(sheet).getByRole('radiogroup', {
      name: 'Type d’opération',
    })
    expect(
      within(kinds)
        .getAllByRole('radio')
        .map((radio) => [
          radio.getAttribute('aria-label'),
          radio.getAttribute('aria-checked'),
        ]),
    ).toEqual([
      ['Dépense', 'true'],
      ['Revenu', 'false'],
      ['Virement', 'false'],
    ])
    await ue.click(within(kinds).getByRole('radio', { name: 'Revenu' }))
    expect(
      within(kinds).getByRole('radio', { name: 'Revenu' }),
    ).toHaveAttribute('aria-checked', 'true')
    expect(
      screen.getByRole('dialog', { name: 'Ajouter un revenu' }),
    ).toBeInTheDocument()
  })

  it('opens the rest from a long press on the + (#1242)', async () => {
    await renderShell(false)
    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    fireEvent.contextMenu(within(bar).getByRole('button', { name: 'Ajouter' }))
    const menu = await screen.findByRole('menu')
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Revenu',
      'Virement',
      'Payé pour quelqu’un',
      'Importer un relevé',
    ])
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('moves to the place touched at once, back if nothing follows (#709)', async () => {
    await renderShell(false)
    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    const budget = within(bar).getByRole('link', { name: 'Budget' })
    vi.useFakeTimers()
    try {
      // The look moves at once; the page (`aria-current`) when it is there.
      fireEvent.pointerDown(budget)
      expect(budget).toHaveAttribute('data-active')
      expect(
        within(bar).getByRole('link', { name: 'Accueil' }),
      ).not.toHaveAttribute('data-active')
      // A touch that led nowhere (dragged away): back to the page's place.
      act(() => {
        vi.advanceTimersByTime(1500)
      })
      expect(budget).not.toHaveAttribute('data-active')
    } finally {
      vi.useRealTimers()
    }
  })

  it('makes « Opérations » current on its page', async () => {
    const router = await renderShell(false)
    await act(() => router.navigate({ to: '/transactions' }))
    const bar = screen.getByRole('navigation', { name: 'Navigation' })
    expect(
      within(bar).getByRole('link', { name: /^Opérations/ }),
    ).toHaveAttribute('aria-current', 'page')
    expect(
      within(bar).getByRole('link', { name: 'Accueil' }),
    ).not.toHaveAttribute('aria-current')
  })

  it('puts the page actions in the header’s « ⋮ » menu (#386)', async () => {
    const ue = userEvent.setup()
    const upload = vi.fn()
    await renderShell(false, [
      {
        label: 'Ajouter une opération',
        icon: <PlusIcon />,
        onSelect: vi.fn(),
        primary: true,
      },
      { label: 'Importer un relevé', icon: <UploadIcon />, onSelect: upload },
    ])

    await ue.click(
      await within(header()).findByRole('button', {
        name: 'Actions de la page',
      }),
    )
    await ue.click(
      await screen.findByRole('menuitem', { name: 'Importer un relevé' }),
    )
    expect(upload).toHaveBeenCalledOnce()
    const title = screen
      .getByRole('heading', { name: 'Tableau de bord' })
      .closest('header') as HTMLElement
    expect(within(title).queryByRole('button')).not.toBeInTheDocument()
  })

  it('puts a month page’s month in its bar, not the header, and « Filtres » by its title (#401)', async () => {
    const ue = userEvent.setup()
    const router = await renderShell(false)
    // Not a month page: no room kept for a month.
    expect(
      document.querySelector('[data-month-placeholder]'),
    ).not.toBeInTheDocument()

    await act(() => router.navigate({ to: '/budget' }))
    await screen.findByRole('heading', { name: 'Budget' })
    const month = document.querySelector<HTMLElement>('[data-page-month]')!
    expect(header()).not.toContainElement(month)
    await ue.click(
      within(month).getByRole('button', { name: 'Mois précédent' }),
    )
    expect(
      within(month).getByRole('button', {
        name: 'Octobre 2026, choisir un mois',
      }),
    ).toBeInTheDocument()
    // Its room is kept from the first render (#401).
    expect(document.querySelector('[data-month-placeholder]')).not.toBeNull()

    const titleEnd = document.querySelector<HTMLElement>(
      '[data-page-title-end]',
    )!
    expect(
      within(titleEnd).getByRole('button', { name: 'Filtres' }),
    ).toBeInTheDocument()
  })
})
