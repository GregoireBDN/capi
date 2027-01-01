import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  Outlet,
  createFileRoute,
  redirect,
  useLocation,
} from '@tanstack/react-router'
import { cn, SidebarInset, SidebarProvider } from '@capi/ui'
import { loadDiscreet, useDiscreet } from '@capi/ui/lib/discreet'
import {
  AddFromLink,
  AppSidebar,
  AppHeader,
  AppTabBar,
  MonthBarSlot,
} from '#/components/app-nav'
import {
  APP_SCROLL_ID,
  EnvironmentStrip,
  PageEdge,
  PageEndSlot,
  PageActionsSlotProvider,
  useKeptScroll,
} from '#/components/app-shell'
import type { UserDto } from '#/api/types.gen'
import { useAppEnvironment } from '#/lib/app-environment'
import { useAuth } from '#/lib/auth-context'
import { isAdminAccount, isAdminPage } from '#/lib/admin-account'
import { isExampleAccount, useLookingAtExample } from '#/lib/example'
import { ExampleFrame } from '#/components/example'
import { FeedbackTab } from '#/components/feedback'
import { requireUser } from '#/lib/auth-guard'
import { rememberCurrentUser } from '#/lib/current-user'
import {
  fetchModules,
  rememberModules,
  requireModuleOf,
} from '#/lib/module-guard'
import { ManualTransactionSheet } from '#/components/expenses'
import { CorrectionRuleSheet } from '#/components/rules'
import {
  CorrectionRuleProvider,
  TransactionEditorProvider,
} from '#/components/transactions'
import { PaidForMeProvider } from '#/components/owed'
import { SearchPanel } from '#/components/search'
import { ModulesProvider } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'
import { useUsage } from '#/lib/usage'
import { readSidebarOpen } from '#/lib/sidebar-state'
import { OfflineLeftovers } from '#/components/pwa'
import { useLaunchQueue } from '#/lib/pwa/launch-queue'
import { TermsUpdateNotice } from '#/components/legal'
import { AnnouncementPrompt, passThisOpening } from '#/components/announcements'

/**
 * Authenticated layout (pathless): every route under `routes/_app/` requires a
 * signed-in user and renders inside the sidebar shell. The guard runs in
 * `beforeLoad`, so during SSR an anonymous request is redirected to `/auth`
 * before any protected markup is produced.
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    // The user's modules (ADR 0013, #982), asked beside the user: every
    // page hides what a switched-off module brings.
    const [user, modules] = await Promise.all([requireUser(), fetchModules()])
    // No data before the address is verified (#567): the API refuses it
    // anyway; the page waits for the emailed link.
    if (!user.emailVerifiedAt) throw redirect({ to: ROUTES.verifyEmail })
    // The admin account holds no money (#704): its pages only.
    if (isAdminAccount(user) && !isAdminPage(location.pathname)) {
      throw redirect({ to: ROUTES.settingsUsers })
    }
    // « Voir un exemple » (#1538): the example's pages, never the welcome
    // nor the settings, which are the user's own.
    if (isExampleAccount(user) && !isExamplePage(location.pathname)) {
      throw redirect({ to: ROUTES.dashboard })
    }
    // A page of a module the user switched off (ADR 0013, #980).
    requireModuleOf(location.pathname, modules)
    return {
      user,
      modules,
      // Shown or hidden fixed sidebar (≥ md), remembered in a cookie and
      // read during SSR so the first render is already right.
      sidebarOpen: readSidebarOpen(),
    }
  },
  component: AppLayout,
})

function AppLayout() {
  const { user: guardUser, sidebarOpen, modules } = Route.useRouteContext()
  // The server ran the guard for the first page: the browser's guard learns
  // its answer, so the first change of page does not wait for the API.
  useEffect(() => {
    rememberCurrentUser(guardUser)
    rememberModules(modules)
  }, [guardUser, modules])
  // Prefer the live auth state (updated after profile edits), fall back to the
  // user resolved by the guard while the client auth context is loading.
  const { user } = useAuth()
  const currentUser = user ?? guardUser
  useUsage(currentUser)
  // « Voir un exemple » (#1538): the pages show the example account in a
  // blue frame, and a save says it is an example.
  const example = useLookingAtExample(currentUser)
  // A website installed before: a link focuses its open window (#539).
  useLaunchQueue()
  const discreet = useDiscreetShell()
  const environment = useAppEnvironment()
  const closed = useLocation({
    select: ({ pathname }) => CLOSED_SCREENS.has(pathname),
  })
  // Documents just added: gone on with or cancelled, never left by the
  // phone's header or tab bar (#1647).
  const alone = useLocation({
    select: (location) => location.pathname === ROUTES.importDocuments,
  })
  if (closed) {
    return (
      <ModulesProvider value={modules}>
        <ClosedLayout environment={environment} />
        <FeedbackTab user={currentUser} />
      </ModulesProvider>
    )
  }

  return (
    // Narrower fixed sidebar on small landscape screens (≥ md, e.g. a phone
    // held sideways) so the page keeps room; 16rem from ~1100px up.
    <ModulesProvider value={modules}>
      {/* The editor every transaction row opens (#975). */}
      <TransactionEditorProvider value={ManualTransactionSheet}>
        <PaidForMeProvider value={ManualTransactionSheet}>
          <SidebarProvider
            defaultOpen={sidebarOpen}
            // The header across the whole width, then the sidebar and the page;
            // from md up header, column and the frame around the page are one
            // chrome surface, the page a rounded panel set into it (#932, after
            // the owner's GitLab capture). The shell is as
            // tall as the window and only the page's area scrolls (#418): the
            // header never moves and the scrollbar starts under it
            // (`body:has([data-app-shell])` in `globals.css`).
            className={cn(
              'relative min-h-0 flex-1 flex-col',
              alone &&
                'max-md:[--app-header:0px] max-md:[--page-safe-bottom:env(safe-area-inset-bottom)] max-md:[&_[data-app-header]]:hidden max-md:[&_[data-slot^=tab-bar]]:hidden',
            )}
            // `--app-header` lives in `globals.css`.
            data-app-shell
            style={
              {
                // 34vw: « Remboursements » whole on a small tablet (#409).
                '--sidebar-width': 'min(16rem, 34vw)',
                // The environment's strip above the header (#932), none on
                // production (`EnvironmentStrip`).
                '--env-strip': environment === 'production' ? '0px' : '1.5rem',
                // The band of « Voir un exemple » under it (#1538).
                '--example-band': example ? '3rem' : '0px',
                // Folded to its icons: a column centred under the header's logo
                // (0.75rem of padding + 0.25rem + half its 1.5rem), with 44px
                // square buttons around 1.1rem icons (`AppSidebar`, #386).
                '--sidebar-width-icon': '3.5rem',
                '--rail-button': '2rem',
              } as CSSProperties
            }
          >
            {/* The header hosts the page's way back, its actions and its month
          (`PageBack`, `PageHeader`, `MonthNavigator`). */}
            {/* Redrawn whole when « Mode discret » changes (#888): every amount is
          formatted again, hidden or in clear (`@capi/ui/lib/discreet`). */}
            <PageActionsSlotProvider key={discreet ? 'discreet' : 'clear'}>
              <ChromeSurface />
              <EnvironmentStrip environment={environment} />
              {example && <ExampleFrame />}
              <AppHeader user={currentUser} />
              <div className="flex min-h-0 min-w-0 flex-1">
                <AppSidebar user={currentUser} />
                {/* Positioned: the phone's tab bar floats at its bottom (#709). */}
                <SidebarInset className="relative min-h-0 min-w-0">
                  {/* The one area that scrolls (#418): sticky elements inside it
                stick to its top (`top-0`), sticky bottom bars to the
                window's bottom. `relative`: what a page positions absolutely
                is clipped and scrolled with it, never left to stretch the
                body. Its id lets the router restore its scroll
                and reset it on a new page (`router.tsx`). */}
                  <div
                    id={APP_SCROLL_ID}
                    data-scroll-restoration-id={APP_SCROLL_ID}
                    // On a phone it reaches up behind `AppHeader`: the page's
                    // folded header takes its place (`globals.css`).
                    className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain max-md:-mt-(--app-header) max-md:scroll-pt-(--app-header) max-md:pt-(--app-header)"
                  >
                    {/* A month page's toolbar, the first thing of the page, above
                  its title, scrolling with it (the owner, #505). */}
                    <MonthBarSlot />
                    {/* The skip link's target (`AppHeader`): focused, the keys
                  scroll this area. The same space above the page's title on
                  every page and width (#418); the end clears the home
                  indicator, and on phones the tab bar (#709), the body no
                  longer padding it. */}
                    <div
                      id="main-content"
                      tabIndex={-1}
                      className="mx-auto w-full max-w-5xl px-4 pt-2.5 pb-[calc(2.5rem+var(--page-safe-bottom))] outline-none sm:px-6 md:pt-5"
                    >
                      {/* The rule panel a correction opens (#1264). */}
                      <CorrectionRuleProvider value={CorrectionRuleSheet}>
                        <Outlet />
                      </CorrectionRuleProvider>
                      {/* The page's rare actions, the last thing of it. */}
                      <PageEndSlot />
                    </div>
                  </div>
                  <PageEdge />
                  {/* The phone's navigation, a capsule floating over the end of
                the page, which scrolls under it (#709). */}
                  <AppTabBar />
                </SidebarInset>
              </div>
            </PageActionsSlotProvider>
            <ShellPrompts user={currentUser} example={example} />
          </SidebarProvider>
        </PaidForMeProvider>
      </TransactionEditorProvider>
      {/* A tester says something about what is shown, panels included
          (#1845). */}
      <FeedbackTab user={currentUser} />
    </ModulesProvider>
  )
}

/**
 * What rises over the shell by itself. None of it is the admin account's
 * (no money, #704) nor the example's (#1538), but the search.
 */
function ShellPrompts({ user, example }: { user: UserDto; example: boolean }) {
  const own = !isAdminAccount(user) && !example
  return (
    <>
      {/* « Ajouter une dépense » from a link, e.g. the evening reminder
          (#723). */}
      {own && <AddFromLink />}
      {/* The search that finds anything (#1570), from the header's
          magnifier, the sidebar's row or ⌘K. */}
      {!isAdminAccount(user) && <SearchPanel />}
      {/* Capi no longer keeps anything to work without a network (#1624). */}
      {!example && <OfflineLeftovers userId={user.id} />}
      {/* Once, when the terms changed since they were accepted (#761). */}
      {user.termsToAccept && <TermsUpdateNotice />}
      {/* The admin's message for this opening (#1850), one at most; not
          over the terms. */}
      {own && !user.termsToAccept && <AnnouncementPrompt userId={user.id} />}
    </>
  )
}

/** The screens of their own, without the shell (`ClosedLayout`). */
const CLOSED_SCREENS: ReadonlySet<string> = new Set([
  ROUTES.welcome,
  ROUTES.demo,
  ROUTES.recoveryKey,
])

/**
 * Whether « Voir un exemple » shows `pathname` (#1538): every page of
 * figures, never the welcome (the way out leads there) nor the settings
 * (the account, its devices and its keys are the user's own).
 */
function isExamplePage(pathname: string): boolean {
  return (
    !CLOSED_SCREENS.has(pathname) &&
    pathname !== ROUTES.settings &&
    !pathname.startsWith(`${ROUTES.settings}/`)
  )
}

/**
 * A screen of its own, without the shell: the welcome (#1536, the owner's
 * « plus fermé, sans le header »), its guided demo (#1913) and the « Code
 * anti-oubli » from Réglages. No header, no menu, no tab bar, and none of the shell's
 * prompts: they wait for the app.
 */
function ClosedLayout({
  environment,
}: {
  environment: ReturnType<typeof useAppEnvironment>
}) {
  useEffect(passThisOpening, [])
  return (
    <div
      className="flex flex-1 flex-col"
      style={
        {
          '--env-strip': environment === 'production' ? '0px' : '1.5rem',
        } as CSSProperties
      }
    >
      <EnvironmentStrip environment={environment} />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 flex-col px-4 pb-4 outline-none sm:px-6"
      >
        <Outlet />
      </main>
    </div>
  )
}

/**
 * The chrome surface from md up (#932): one flat layer under the header,
 * the column and around the page's panel, so they are one surface with nothing where header and column meet.
 * Under them all, which come after it.
 */
function ChromeSurface() {
  return (
    <div
      aria-hidden
      data-chrome-surface
      // A shade apart from the page (#932, the owner's « 2 · Moyen »).
      className="pointer-events-none absolute inset-0 hidden bg-(--chrome-surface) md:block"
    />
  )
}

/**
 * « Mode discret » (#888): reads this device's choice once hydrated (the
 * server cannot know it), then lets the shell show (`data-discreet-ready`,
 * `globals.css`) once it is drawn with that choice.
 */
function useDiscreetShell(): boolean {
  const discreet = useDiscreet()
  useKeptScroll(discreet)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    loadDiscreet()
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (loaded) document.documentElement.setAttribute('data-discreet-ready', '')
  }, [loaded, discreet])
  return discreet
}
