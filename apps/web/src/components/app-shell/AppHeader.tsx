import { Link } from '@tanstack/react-router'
import { homeFor, isAdminAccount } from '#/lib/admin-account'
import { cn } from '@capi/ui'
import type { UserDto } from '#/api/types.gen'
import { useAppEnvironment } from '#/lib/app-environment'
import { useReviewCount } from '#/lib/review-count'
import { AccountMenu } from './AccountMenu'
import { DiscreetToggle } from './DiscreetToggle'
import { useSetPageActionsSlot, useSetPageBackSlot } from './page-actions'
import { CapiWordmark } from '#/components/brand/CapiWordmark'
import {
  EnvironmentBadge,
  environmentBanner,
  onEnvironmentBanner,
} from './EnvironmentBadge'

/**
 * Header of the authenticated layout, on every width (#386, the owner's
 * direction « A », after Azure DevOps), above the sidebar; from md up one
 * surface with it, the page a rounded panel below (#932, after the owner's
 * GitLab capture):
 *
 * - No ☰ (#709): on phones the navigation is the tab bar at the bottom
 *   (`AppTabBar`); from `md` up the sidebar is on screen and folds from its
 *   own foot (`AppSidebar`).
 * - The logo, back to the dashboard; a sub-page's way back (`PageBack`,
 *   #404) follows it from `md` up as a breadcrumb « Comptes › Compte
 *   courant », and takes its place on phones as « ‹ Comptes ».
 * - The page's actions behind one « ⋮ » (`PageHeader`), on every width,
 *   only on a page that has some: the same header everywhere (the owner's
 *   choice on #386, after trying them as icons, beside the title, and a
 *   permanent « + Ajouter une dépense »).
 * - The eye of « Mode discret » (#888), on every width: hides every amount.
 * - The avatar, from `md` up: the account menu (`AccountMenu`). A phone
 *   has none (#714): theme and sign-out are in Réglages, « Moi » on top of
 *   the Menu tab.
 *
 * A month page's month is not in it: it is the bar at the top of the page's
 * column (`MonthBarSlot`, #401), at the top of the page (#505).
 *
 * `h-12` on every width (`--app-header`, `globals.css`), out of the
 * scrolling area (#418): the page scrolls under it in its own area, so a
 * page's sticky elements stick to that area's top (`top-0`).
 *
 * Glass on phones (#505): a soft shadow below instead of a line, round glass
 * buttons. From md up no fill or shadow of its own: the chrome surface
 * behind it and the column (`routes/_app.tsx`, #932).
 *
 * Its colour and the mark beside the name tell the environment (#454, #581,
 * `APP_ENVIRONMENT`, the owner's « C · Chantier »): violet and hatched on a
 * local server, yellow on staging, the usual glass and the name alone on
 * production (`EnvironmentBadge`); from md up the colour is the chrome
 * surface's, under header, column and the frame around the page.
 */
export function AppHeader({ user }: { user: UserDto }) {
  const setActionsSlot = useSetPageActionsSlot()
  const setBackSlot = useSetPageBackSlot()
  // Loads the « À revoir » count on every width: Mouvements' « ⋮ » and
  // Opérations' chip read it (`useKnownReviewCount`).
  useReviewCount()
  const environment = useAppEnvironment()

  return (
    <header
      data-app-header
      className={cn(
        // Phones: glass chrome (#505), no line below, a soft shadow
        // instead. From md up no fill of its own (#932): the chrome surface
        // behind it shows through, one surface with the column.
        'group/header relative z-20 flex h-12 shrink-0 items-center gap-1 px-2 max-md:glass-chrome md:gap-2 md:px-3',
        environmentBanner(environment),
        'md:bg-transparent! md:bg-none!',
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
        className="flex h-11 shrink-0 items-center gap-2 rounded-lg px-1 no-underline group-has-[[data-page-back]:not(:empty)]/header:max-md:hidden"
      >
        {/* 44px like the buttons, moved down by half the « p »'s descender
            so « Ca » sits on the header's middle line (#434). */}
        <CapiWordmark
          className="h-8 translate-y-[9%]"
          onBanner={onEnvironmentBanner(environment)}
        />
        <EnvironmentBadge environment={environment} />
      </Link>
      <div
        ref={setBackSlot}
        data-page-back
        className="flex min-w-0 items-center empty:hidden md:ml-1"
      />
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {/* « Mode discret » (#888); the admin account holds no money. */}
        {!isAdminAccount(user) && <DiscreetToggle />}
        <div
          ref={setActionsSlot}
          data-page-actions
          className="flex items-center gap-1 empty:hidden"
        />
        <div className="flex max-md:hidden">
          <AccountMenu user={user} />
        </div>
      </div>
    </header>
  )
}
