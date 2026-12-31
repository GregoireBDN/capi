import { Link } from '@tanstack/react-router'
import { homeFor, isAdminAccount } from '#/lib/admin-account'
import { cn } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { useAppEnvironment } from '#/lib/app-environment'
import { useReviewCount } from '#/lib/review-count'
import { isExampleAccount } from '#/lib/example'
import { AccountMenu } from './AccountMenu'
import { DiscreetToggle } from './DiscreetToggle'
import { OfflineMark } from './OfflineMark'
import { SearchKey } from './SearchKey'
import { SettingsKey } from './SettingsKey'
import { useSetPageActionsSlot, EnvironmentBadge } from '#/components/app-shell'
import { CapiWordmark } from '#/components/brand'

/**
 * Header of the authenticated layout, on every width (#386, the owner's
 * direction « A », after Azure DevOps), above the sidebar; from md up one
 * surface with it, the page a rounded panel below (#932, after the owner's
 * GitLab capture):
 *
 * - No ☰ (#709): on phones the navigation is the tab bar at the bottom
 *   (`AppTabBar`); from `md` up the sidebar is on screen and folds from its
 *   own foot (`AppSidebar`).
 * - The logo, back to the dashboard, on every page and width. Nothing of
 *   the page shown sits beside it: a sub-page's way back is in the page,
 *   above its title (`PageBack`, #957).
 * - The page's actions behind one « ⋮ » (`PageHeader`), on every width,
 *   only on a page that has some: the same header everywhere (the owner's
 *   choice on #386, after trying them as icons, beside the title, and a
 *   permanent « + Ajouter une dépense »).
 * - The eye of « Mode discret » (#888), on every width: hides every amount.
 * - On a phone, before the eye, the magnifier of the search that finds
 *   anything (#1570, `SearchKey`); a computer has it in the sidebar.
 * - On a phone, after the eye, the wheel of Réglages (`SettingsKey`), where
 *   a phone finds its account, the theme and the sign-out (#714).
 * - The avatar, from `md` up: the account menu (`AccountMenu`).
 *
 * A month page's month is not in it: it is the bar at the top of the page's
 * column (`MonthBarSlot`, #401), at the top of the page (#505).
 *
 * 52px high on phones (the owner's « B · Compact », #1176: lighter chrome,
 * the page leads), `h-12` from md up (`--app-header`, `globals.css`), out of the
 * scrolling area (#418): the page scrolls under it in its own area, so a
 * page's sticky elements stick to that area's top (`top-0`).
 *
 * As a phone's page moves, the page's folded header takes its place: « Capi »
 * goes, the keys stay, the eye and the wheel alone beside the page's figure (« Le chiffre te
 * suit », #1838, `globals.css`).
 *
 * No glass of its own on any width: the page does not scroll under it, and
 * the owner wants the blur on the phone's tab bar only (2026-12-11). On
 * phones it is the page's own colour, opaque and sticky, no blur or shadow,
 * with round white buttons (`CHROME_DISC`), which also keeps iOS 26's frosted status bar
 * away from it; from md up the chrome surface behind it and the column
 * (`routes/_app.tsx`, #932).
 *
 * The coloured mark beside the name tells the environment (#454, #581,
 * `APP_ENVIRONMENT`, `EnvironmentBadge`), with the strip above the header
 * (`EnvironmentStrip`, #932); production shows the name alone.
 */
export function AppHeader({ user }: { user: UserDto }) {
  const setActionsSlot = useSetPageActionsSlot()
  // Loads the « À revoir » count on every width: Mouvements' « ⋮ » and
  // Opérations' chip read it (`useKnownReviewCount`).
  useReviewCount()
  const environment = useAppEnvironment()

  return (
    <header
      data-app-header
      className={cn(
        // On phones the page's own colour, opaque, no blur or shadow (the
        // owner, 2026-12-11); from md up no fill of its own: the chrome
        // surface behind it, one surface with the column (#932).
        // Sticky (it never moves: only the page's area scrolls, #418) and
        // opaque, so that iOS 26's installed app paints its status bar in
        // the header's colour instead of a frosted blur over the top of the
        // page (WebKit takes that colour from a fixed or sticky element
        // across the top; on staging the environment strip above it).
        'group/header sticky top-0 z-20 flex h-[52px] shrink-0 items-center gap-1 px-2 max-md:bg-background md:h-12 md:gap-2 md:px-3',
      )}
    >
      <a
        href="#main-content"
        // Visually hidden until focused: its box only appears with the focus.
        className="focus:bg-background focus-visible:ring-ring/50 sr-only text-sm font-medium focus:not-sr-only focus:absolute focus:top-1 focus:left-2 focus:z-30 focus:rounded-lg focus:px-3 focus:py-2 focus-visible:ring-[3px]"
      >
        Aller au contenu
      </a>
      <Link
        to={homeFor(user)}
        data-app-name
        className="flex h-11 shrink-0 items-center gap-2 rounded-lg px-1 no-underline"
      >
        {/* 30px on phones (« B · Compact », #1176), 44px from md up, moved
            down by half the « p »'s descender so « Ca » sits on the
            header's middle line (#434). */}
        <CapiWordmark className="h-[30px] translate-y-[9%] md:h-8" />
        <EnvironmentBadge environment={environment} />
      </Link>
      <div data-app-keys className="ml-auto flex shrink-0 items-center gap-2">
        {/* « Mode discret » (#888); the admin account holds no money. */}
        <OfflineMark />
        {/* The search that finds anything (#1570), a phone's way to it. */}
        {!isAdminAccount(user) && <SearchKey />}
        {!isAdminAccount(user) && <DiscreetToggle />}
        {/* Not the admin's, whose tab bar holds it, nor the example's
            (#1538): the settings are the user's own. */}
        {!isAdminAccount(user) && !isExampleAccount(user) && <SettingsKey />}
        <div
          ref={setActionsSlot}
          data-page-actions
          className="flex items-center gap-1 empty:hidden"
        />
        {/* None in « Voir un exemple » (#1538): the band has the way out. */}
        {!isExampleAccount(user) && (
          <div className="flex max-md:hidden">
            <AccountMenu user={user} />
          </div>
        )}
      </div>
    </header>
  )
}
