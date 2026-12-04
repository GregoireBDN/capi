import {
  ActivityIcon,
  BitcoinIcon,
  CalendarRangeIcon,
  FileUpIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  NotebookPenIcon,
  PiggyBankIcon,
  TargetIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { isMonth } from '#/lib/calendar'
import { ROUTES } from '#/lib/routes'

export interface NavItem {
  label: string
  to: (typeof ROUTES)[
    | 'dashboard'
    | 'spending'
    | 'budget'
    | 'monthReview'
    | 'yearReview'
    | 'savings'
    | 'owed'
    | 'crypto'
    | 'accounts'
    | 'import'
    | 'settingsUsers']
  icon: LucideIcon
  /**
   * Counter shown next to the label: the transactions to review, opening
   * Opérations filtered on « À revoir » (#322, on « Mouvements » since #393),
   * or what people owe the owner (#359).
   */
  badge?: 'reviewCount' | 'owedTotal'
  /**
   * Sub-pages out of the sidebar whose current entry is this one (#393:
   * Opérations, Mouvements' second tab since #498, highlights « Mouvements »;
   * Abonnements, Budget's second tab, highlights « Budget », #711).
   */
  alsoActiveOn?: readonly string[]
}

/**
 * A titled group of the sidebar (#386; #409: « Au quotidien », « Patrimoine »,
 * « Outils »).
 */
export interface NavGroup {
  label: string
  items: readonly NavItem[]
}

/**
 * Pages showing one month (`?month=YYYY-MM`): moving between them keeps the
 * month chosen (the nav links carry it).
 */
const MONTH_PAGES: readonly string[] = [
  ROUTES.spending,
  ROUTES.transactions,
  ROUTES.budget,
  ROUTES.savings,
  ROUTES.monthReview,
]

/**
 * The month a nav link to `to` carries: the one in the URL of the month
 * page shown, when `to` is another month page; else none (the page opens on
 * its default month).
 */
export function carriedMonth(
  pathname: string,
  search: Record<string, unknown>,
  to: string,
): string | undefined {
  if (to === pathname || !MONTH_PAGES.includes(to)) return undefined
  if (!MONTH_PAGES.includes(pathname)) return undefined
  const { month } = search
  return typeof month === 'string' && isMonth(month) ? month : undefined
}

/**
 * Main navigation of the authenticated app, in groups (#386, the owner's
 * direction « A »; #409): what the owner follows day to day (« Au quotidien »,
 * Abonnements inside Budget since #711), what he holds, then the tools. Navigation only: Réglages (and Catégories, Règles, Claude et
 * accès inside it) is reached from the account menu, the header's avatar.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Au quotidien',
    items: [
      {
        label: 'Tableau de bord',
        to: ROUTES.dashboard,
        icon: LayoutDashboardIcon,
      },
      // Opérations is its second tab (#498, a sub-page since #393): it
      // keeps « Mouvements » current, and the « À revoir » count sits here.
      {
        label: 'Mouvements',
        to: ROUTES.spending,
        icon: ActivityIcon,
        badge: 'reviewCount',
        alsoActiveOn: [ROUTES.transactions],
      },
      // Abonnements is its second tab (#711): it keeps « Budget » current.
      {
        label: 'Budget',
        to: ROUTES.budget,
        icon: TargetIcon,
        alsoActiveOn: [ROUTES.subscriptions],
      },
      {
        label: 'Bilan du mois',
        to: ROUTES.monthReview,
        icon: NotebookPenIcon,
      },
      // The year at a glance (#666).
      {
        label: 'Bilan de l’année',
        to: ROUTES.yearReview,
        icon: CalendarRangeIcon,
      },
    ],
  },
  {
    label: 'Patrimoine',
    items: [
      { label: 'Comptes', to: ROUTES.accounts, icon: LandmarkIcon },
      { label: 'Épargne', to: ROUTES.savings, icon: PiggyBankIcon },
      { label: 'Crypto', to: ROUTES.crypto, icon: BitcoinIcon },
      // What people owe the owner, both ways on its page (#359).
      {
        label: 'Dépenses partagées',
        to: ROUTES.owed,
        icon: UsersRoundIcon,
        badge: 'owedTotal',
      },
    ],
  },
  {
    label: 'Outils',
    items: [{ label: 'Relevés', to: ROUTES.import, icon: FileUpIcon }],
  },
]

/**
 * The admin account's navigation (#704): it manages the users and holds no
 * money, so Utilisateurs is all it has beside Réglages.
 */
export const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Administration',
    items: [
      { label: 'Utilisateurs', to: ROUTES.settingsUsers, icon: UsersRoundIcon },
    ],
  },
]

/** Every page of the navigation, in display order. */
export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(
  (group) => group.items,
)

/**
 * The settings pages (#261, #300): the Réglages list, its sections' screens
 * under `/settings/…` and the Catégories and Règles pages it opens. The
 * account menu's « Réglages » is the current entry on all of them.
 */
const SETTINGS_PAGES: readonly string[] = [
  ROUTES.settings,
  ROUTES.categories,
  ROUTES.rules,
]

/** Whether `pathname` is one of the settings pages. */
export function isSettingsPage(pathname: string): boolean {
  return SETTINGS_PAGES.some((to) => isNavItemActive(pathname, to))
}

/** A nav item is active on its own page and on any page nested below it. */
export function isNavItemActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`)
}

/**
 * Whether `item` is the current entry: its page, a nested page or one of
 * the sub-pages it stands for (`alsoActiveOn`).
 */
export function isNavEntryActive(pathname: string, item: NavItem): boolean {
  return [item.to, ...(item.alsoActiveOn ?? [])].some((to) =>
    isNavItemActive(pathname, to),
  )
}
