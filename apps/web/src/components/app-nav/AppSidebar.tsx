import { Link, useRouterState } from '@tanstack/react-router'
import { QueryClientContext, useQuery } from '@tanstack/react-query'
import { useContext, useEffect, useState } from 'react'
import { useTodos } from '#/components/todos'
import { owedSummaryQuery } from '#/components/owed'
import { formatCents, formatWholeEuros } from '@capi/shared/money'
import {
  LayoutGridIcon,
  ListChecksIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SettingsIcon,
} from 'lucide-react'
import {
  COUNT_PILL,
  Kbd,
  NotificationDot,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  TooltipProvider,
  cn,
  useSidebar,
} from '@capi/ui'
import { REVIEW_SEARCH } from '@capi/shared/transaction-search'
import { plural } from '@capi/shared/plural'
import { RAIL_ROW } from '#/components/app-shell'
import type { UserDto } from '#/api/types.gen'
import { SettingsNav } from '#/components/settings'
import type { PageBefore } from '#/components/settings'
import { useReviewCount } from '#/lib/review-count'
import { ROUTES } from '#/lib/routes'
import { isAdminAccount } from '#/lib/admin-account'
import { isExampleAccount } from '#/lib/example'
import { useAuth } from '#/lib/auth-context'
import { useModules } from '#/lib/modules'
import { setSearchOpen, useSearchShortcut } from '#/lib/search-open'
import { useSidebarPages } from '#/lib/sidebar-pages'
import {
  ADMIN_NAV_GROUPS,
  NAV_GROUPS,
  shownNavGroups,
  sidebarEntries,
  carriedMonth,
  isNavEntryActive,
  isNavItemActive,
  isSettingsPage,
} from './nav-items'
import type { NavItem } from './nav-items'

/** Search of a nav link: the month carried, else none. */
function monthSearch(month: string | undefined): { month?: string } {
  return month === undefined ? {} : { month }
}

/**
 * Sidebar of the authenticated layout (#386, the owner's direction « A »,
 * after Azure DevOps): the pages the owner keeps there, six by default, then
 * « Menu », the page of tiles for the others (the phone's Menu), where he
 * chooses which are where (#1475, his « B · L'essentiel + Plus », then his
 * ask: tiles on the page, not rows unfolding; no group titles, no page gone); at its foot « Réglages » and the button that folds it. From `md` up it is a fixed
 * column under the header (`AppHeader`), folded down to its icons and back
 * by that button (or Cmd/Ctrl+B); folded, the page names show as tooltips. Below `md` it is not
 * rendered: the tab bar at the bottom navigates (#709, `AppTabBar`). Who is signed in, the theme
 * and the sign-out are in the header's account menu (`AccountMenu`). On a
 * settings page the list of Réglages takes the pages' place (`SettingsNav`).
 */
export function AppSidebar({ user: guardUser }: { user?: UserDto }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { isMobile } = useSidebar()
  // The guard's until the browser knows it: the right list at once.
  const user = useAuth().user ?? guardUser
  const back = usePageBeforeSettings()

  // Phones navigate with the tab bar (#709, `AppTabBar`): no sheet.
  if (isMobile) return null

  return (
    <TooltipProvider delayDuration={300}>
      {/* Inset (#932, after the owner's GitLab capture): under the header,
          the column, the header and the frame around the page are one
          chrome surface (`routes/_app.tsx`), the page a rounded panel set
          into it. From md up the column starts under the header, which
          already keeps clear of the notch. */}
      <Sidebar
        collapsible="icon"
        variant="inset"
        // Under the environment's strip, if any, and the header.
        className="[--sidebar-fade:var(--chrome-surface)] md:top-[calc(env(safe-area-inset-top)+var(--env-strip)+var(--example-band,0px)+var(--app-header))] md:pt-0"
      >
        {user && inSettings(pathname, isAdminAccount(user)) ? (
          <SettingsNav user={user} pathname={pathname} back={back} />
        ) : (
          <PagesNav pathname={pathname} />
        )}
        {/* The row that folds the column, a row of its own (#932, after the
            owner's photos of a GitLab-style app): icon and « Réduire le
            menu », folded the icon alone. */}
        <SidebarFooter className="pt-0">
          <SidebarMenu>
            <FoldRow />
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    </TooltipProvider>
  )
}

/** The pages, « Menu », then at the foot « À faire » and « Réglages ». */
function PagesNav({ pathname }: { pathname: string }) {
  const search = useRouterState({ select: (s) => s.location.search })
  const reviewCount = useReviewCount()
  // The badge reads the query cache when the app provides one.
  const queryClient = useContext(QueryClientContext)

  // The admin account has its own short list (#704).
  const { user } = useAuth()
  const admin = user ? isAdminAccount(user) : false
  const isOn = useModules()
  const chosen = useSidebarPages()
  const { main, more } = sidebarEntries(
    admin ? ADMIN_NAV_GROUPS : shownNavGroups(NAV_GROUPS, isOn),
    chosen,
  )
  // « Menu » is the current entry on its own page and on its tiles' pages.
  const onMore =
    pathname === ROUTES.menu ||
    more.some((item) => isNavEntryActive(pathname, item))

  function renderItem(item: NavItem) {
    const { label, to, icon: Icon, badge } = item
    const active = isNavEntryActive(pathname, item)
    const count = badge === 'reviewCount' ? reviewCount : null
    return (
      <SidebarMenuItem
        key={to}
        // The owed amount is shown only where it fits beside the name.
        className={cn(badge === 'owedTotal' && '@container/nav-item')}
      >
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={label}
          className={RAIL_ROW}
        >
          <Link
            to={to}
            search={monthSearch(carriedMonth(pathname, search, to))}
            aria-current={active ? 'page' : undefined}
          >
            <Icon />
            <span>{label}</span>
          </Link>
        </SidebarMenuButton>
        {/* The badge is a link of its own: Opérations filtered on « À
            revoir » (#322), on « Mouvements », whose sub-page it is (#393).
            Hidden while the column is folded. */}
        {/* What people owe the owner (#359), hidden at 0. */}
        {badge === 'owedTotal' && queryClient && <OwedBadge to={to} />}
        {count !== null && count > 0 && (
          <Link
            to={ROUTES.transactions}
            search={REVIEW_SEARCH}
            data-testid={`nav-badge-${to}`}
            aria-label={plural(
              count,
              'opération à revoir',
              'opérations à revoir',
            )}
            title="Voir les opérations à revoir"
            className={cn(
              COUNT_PILL,
              'focus-visible:ring-sidebar-ring touch-hitbox absolute top-1/2 right-2 -translate-y-1/2 outline-none select-none hover:opacity-90 focus-visible:ring-2 group-data-[collapsible=icon]:hidden',
            )}
          >
            {/* In a span: the link's 44px touch area (::after) must not
                count as text sticking out of the badge. */}
            <span>{count > 99 ? '99+' : count}</span>
          </Link>
        )}
        {/* Folded, the dot every icon button with something waiting has
            (`NotificationDot`, #393), astride the corner of the 44px button,
            rounded `--radius-md`, ringed in the sidebar's colour. */}
        {count !== null && count > 0 && (
          <NotificationDot
            aria-hidden
            data-testid="nav-review-dot"
            box="var(--rail-button)"
            radius="var(--radius-md)"
            className="hidden group-data-[collapsible=icon]:block [&>span]:ring-sidebar"
          />
        )}
      </SidebarMenuItem>
    )
  }

  return (
    <>
      <SidebarContent>
        <nav aria-label="Navigation principale" className="contents">
          <SidebarGroup className="py-1 group-data-[collapsible=icon]:py-1.5">
            <SidebarGroupContent>
              {/* A little room between rows, so a hovered one beside the
                    current one reads apart (#386). */}
              <SidebarMenu className="gap-0.5">
                {!admin && <SearchEntry />}
                {main.map(renderItem)}
                {!admin && (
                  <SidebarMenuItem>
                    <SidebarMenuButton
                      asChild
                      isActive={onMore}
                      tooltip="Menu"
                      className={RAIL_ROW}
                    >
                      <Link
                        to={ROUTES.menu}
                        aria-current={onMore ? 'page' : undefined}
                      >
                        <LayoutGridIcon />
                        <span>Menu</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
      </SidebarContent>

      <SidebarFooter className="pb-0">
        <SidebarMenu className="gap-0.5">
          {!admin && queryClient && (
            <TodoEntry active={pathname === ROUTES.todo} />
          )}
          <SettingsEntry active={inSettings(pathname, admin)} />
        </SidebarMenu>
      </SidebarFooter>
    </>
  )
}

/** On a settings page; the admin's Utilisateurs is one of its pages (#704). */
const inSettings = (pathname: string, admin: boolean) =>
  isSettingsPage(pathname) &&
  !(admin && isNavItemActive(pathname, ROUTES.settingsUsers))

function FoldRow() {
  const { open, toggleSidebar } = useSidebar()
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip="Agrandir le menu"
        aria-expanded={open}
        onClick={toggleSidebar}
        className={cn(RAIL_ROW, 'text-muted-foreground')}
      >
        {open ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
        <span>{open ? 'Réduire le menu' : 'Agrandir le menu'}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

/**
 * Where « Retour » of the settings' column leads: the page left for
 * Réglages, else the dashboard (a settings page opened by its address).
 */
function usePageBeforeSettings(): PageBefore {
  const location = useRouterState({ select: (s) => s.location })
  const [page, setPage] = useState<PageBefore>({ to: ROUTES.dashboard })
  const { pathname: to, search } = location
  useEffect(() => {
    if (!isSettingsPage(to)) setPage({ to, search })
  }, [to, search])
  return page
}

/**
 * « Rechercher » (#1570): the search that finds anything, the first row of
 * the column, with the keys that open it from any page; folded, the
 * magnifier alone. A phone has it in the header (`SearchKey`).
 */
function SearchEntry() {
  const keys = useSearchShortcut()
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip="Rechercher"
        aria-keyshortcuts="Meta+K Control+K"
        onClick={() => setSearchOpen(true)}
        className={cn(RAIL_ROW, 'text-muted-foreground')}
      >
        <SearchIcon />
        <span>Rechercher</span>
      </SidebarMenuButton>
      <Kbd
        aria-hidden
        className="bg-glass-fill absolute top-1/2 right-2 -translate-y-1/2 group-data-[collapsible=icon]:hidden"
      >
        {keys}
      </Kbd>
    </SidebarMenuItem>
  )
}

/**
 * « À faire » (#949): what is waiting, on its own screen, kept off the
 * dashboard. Shown only when something waits, with the count every badge
 * of the column has (`COUNT_PILL`, like « À revoir » on Mouvements), the
 * dot when folded.
 */
function TodoEntry({ active }: { active: boolean }) {
  const count = useTodos().length
  if (count === 0) return null
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip="À faire"
        className={RAIL_ROW}
      >
        <Link to={ROUTES.todo} aria-current={active ? 'page' : undefined}>
          <ListChecksIcon />
          <span>À faire</span>
        </Link>
      </SidebarMenuButton>
      <span
        data-testid="nav-badge-todo"
        aria-label={`${count} à faire`}
        className={cn(
          COUNT_PILL,
          'pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 group-data-[collapsible=icon]:hidden',
        )}
      >
        <span aria-hidden>{count > 99 ? '99+' : count}</span>
      </span>
      <NotificationDot
        aria-hidden
        box="var(--rail-button)"
        radius="var(--radius-md)"
        className="hidden group-data-[collapsible=icon]:block [&>span]:ring-sidebar"
      />
    </SidebarMenuItem>
  )
}

/**
 * What people owe the owner (#359), whole euros, hidden at 0, and wherever
 * the row is too narrow for it beside « Remboursements » (#409: the
 * phone's menu, the column of small tablets), so the name is never covered.
 */
function OwedBadge({ to }: { to: string }) {
  const owed = useQuery(owedSummaryQuery)
  const total = owed.data?.owedToMe.totalCents ?? 0
  if (total <= 0) return null
  return (
    <span
      data-testid={`nav-badge-${to}`}
      aria-label={`On me doit ${formatCents(total)}`}
      className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 text-xs whitespace-nowrap tabular-nums group-data-[collapsible=icon]:hidden @[14rem]/nav-item:block"
    >
      {formatWholeEuros(total)}
    </span>
  )
}

/**
 * « Réglages », the one way to the settings pages; none in « Voir un
 * exemple » (#1538), where the settings are the user's own.
 */
function SettingsEntry({ active }: { active: boolean }) {
  const { user } = useAuth()
  if (isExampleAccount(user)) return null
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={active}
        tooltip="Réglages"
        className={RAIL_ROW}
      >
        <Link
          to={ROUTES.settings}
          // Current as `active` says, not on every page below /settings
          // (the admin's Utilisateurs has its own entry).
          activeOptions={{ exact: true }}
          aria-current={active ? 'page' : undefined}
        >
          <SettingsIcon />
          <span>Réglages</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}
