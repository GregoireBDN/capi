import {
  ArrowRightLeftIcon,
  BanknoteIcon,
  BotIcon,
  CalendarSyncIcon,
  ChartPieIcon,
  FileUpIcon,
  FolderLockIcon,
  HouseIcon,
  LandmarkIcon,
  NotebookPenIcon,
  PiggyBankIcon,
  TrendingUpIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { NavRowTone } from '@capi/ui'
import { moduleOfPath } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import { isMonth } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'
import type { SidebarPages } from '#/lib/sidebar-pages'

export interface NavItem {
  label: string
  to: (typeof ROUTES)[
    | 'dashboard'
    | 'transactions'
    | 'budget'
    | 'subscriptions'
    | 'monthReview'
    | 'yearReview'
    | 'forecast'
    | 'owed'
    | 'salary'
    | 'accounts'
    | 'reserves'
    | 'import'
    | 'documents'
    | 'assistants'
    | 'settingsUsers']
  icon: LucideIcon
  /**
   * Counter shown next to the label: the transactions to review, opening
   * Opérations filtered on « À revoir » (#322),
   * or what people owe the owner (#359).
   */
  badge?: 'reviewCount' | 'owedTotal'
  /**
   * Sub-pages out of the sidebar whose current entry is this one (the
   * year's review highlights « Bilans », #712; Épargne and Crypto highlight
   * « Patrimoine », #713).
   */
  alsoActiveOn?: readonly string[]
  /**
   * A place of the phone's tab bar (#709): its name there, and its icon
   * when it differs. Every other page is a tile of the Menu screen.
   */
  tab?: {
    label: string
    icon?: LucideIcon
    /** Pages opened from it that keep it current (the dashboard's cards). */
    alsoActiveOn?: readonly string[]
  }
  /** The hue of its tile on the phone's Menu screen (#709). */
  tone?: NavRowTone
  /**
   * Where the entry leads while the module of its own page is off (#982):
   * « Bilans » opens the year when the month close is off.
   */
  fallbackTo?: NavItem['to']
  /**
   * A tile of the computer's Menu page until the owner moves it into
   * the sidebar (#1475, his « B · L'essentiel + Plus »): a page he opens
   * now and then, out of the default short list.
   */
  more?: true
}

/**
 * A group of pages (#386; #409: « Au quotidien », « Avoirs », « Outils »):
 * the order of the sidebar and of the phone's Menu. Its title is no longer
 * shown (#1475).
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
  ROUTES.transactions,
  ROUTES.budget,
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
 * Abonnements a page of its own again since #942), what he holds and is owed
 * (« Avoirs », one « Patrimoine » entry since #713), then the tools. The
 * computer's sidebar shows six of them and « Menu », a page of tiles for the
 * others, and the owner chooses which are where (`sidebarEntries`, #1475). Navigation only: Réglages (and Catégories, Règles inside it) is reached from the account menu, the header's avatar.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  {
    label: 'Au quotidien',
    items: [
      {
        label: 'Tableau de bord',
        to: ROUTES.dashboard,
        // A house, on the computer as on the phone: the Menu has the grid
        // of squares, and two grids looked alike (the owner, 2026-12-26).
        icon: HouseIcon,
        // Its card opens the net worth: still « Accueil ».
        tab: {
          label: 'Accueil',
          alsoActiveOn: [ROUTES.netWorth],
        },
      },
      // Budget then Opérations, on each side of the phone's « + » (the
      // owner, 2026-12-12).
      {
        label: 'Budget',
        to: ROUTES.budget,
        icon: ChartPieIcon,
        // A shared budget's page (#1267) is part of Budget.
        alsoActiveOn: ['/shared-budgets'],
        tab: { label: 'Budget' },
        // Its hue where the computer's pages are sorted (#1475).
        tone: 'amber',
      },
      // Mouvements' only page since its « Résumé » left (the owner,
      // 2026-12-12: Budget says it better); the « À revoir » count sits here.
      {
        label: 'Opérations',
        to: ROUTES.transactions,
        icon: ArrowRightLeftIcon,
        badge: 'reviewCount',
        tab: { label: 'Opérations' },
        tone: 'blue',
      },
      // Out of Budget's tabs (#711) into a Menu tile (#942, the owner): the
      // Budget screen keeps its room for the budget alone.
      {
        label: 'Abonnements',
        to: ROUTES.subscriptions,
        icon: CalendarSyncIcon,
        tone: 'pink',
      },
      // The month's and the year's reviews, « Mois · Année » (#712): the
      // year (#666) keeps « Bilans » current.
      {
        label: 'Bilans',
        more: true,
        to: ROUTES.monthReview,
        icon: NotebookPenIcon,
        alsoActiveOn: [ROUTES.yearReview],
        fallbackTo: ROUTES.yearReview,
        tone: 'violet',
      },
      // A page of the Menu, as in the phone app (#1551): the dashboard's
      // « Fin de mois » card is gone and nothing else led to it.
      {
        label: 'Prévision',
        more: true,
        to: ROUTES.forecast,
        icon: TrendingUpIcon,
        tone: 'blue',
      },
    ],
  },
  {
    label: 'Avoirs',
    items: [
      // What the owner holds (#713): Crypto, a row of the accounts list,
      // keeps it current.
      {
        label: 'Patrimoine',
        to: ROUTES.accounts,
        icon: LandmarkIcon,
        alsoActiveOn: [ROUTES.crypto],
        tone: 'blue',
      },
      // The savings plan (#996, Épargne out of Patrimoine): its envelopes'
      // pages keep it current.
      {
        label: 'Réserves',
        more: true,
        to: ROUTES.reserves,
        icon: PiggyBankIcon,
        alsoActiveOn: ['/envelopes'],
        tone: 'blue',
      },
      // The salary set by hand, its payslips and the bank row (#791).
      {
        label: 'Salaire',
        more: true,
        to: ROUTES.salary,
        icon: BanknoteIcon,
        tone: 'green',
      },
      // What people owe the owner, both ways on its page (#359).
      {
        label: 'Dépenses partagées',
        to: ROUTES.owed,
        icon: UsersRoundIcon,
        badge: 'owedTotal',
        tone: 'orange',
      },
    ],
  },
  {
    label: 'Outils',
    items: [
      {
        label: 'Relevés',
        to: ROUTES.import,
        icon: FileUpIcon,
        tone: 'muted',
        more: true,
      },
      // The vault of PDFs (#789), opened by a fresh sign-in.
      {
        label: 'Documents',
        more: true,
        to: ROUTES.documents,
        icon: FolderLockIcon,
        tone: 'muted',
      },
      // Claude, ChatGPT, Gemini (#1054): a page of « Assistant IA » (#1053),
      // out of Réglages.
      {
        label: 'Assistants',
        more: true,
        to: ROUTES.assistants,
        icon: BotIcon,
        tone: 'amber',
      },
    ],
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

/**
 * The navigation with what switched-off modules bring left out (ADR 0013,
 * #982): an entry whose page is off leads to its `fallbackTo` when that
 * one is on, else leaves; a group left empty leaves too.
 */
export function shownNavGroups(
  groups: readonly NavGroup[],
  isOn: (id: ModuleId) => boolean,
): NavGroup[] {
  const shown = (to: string) => {
    const module = moduleOfPath(to)
    return module === undefined || isOn(module)
  }
  return groups
    .map((group) => ({
      ...group,
      items: group.items.flatMap((item): NavItem[] => {
        if (shown(item.to)) return [item]
        if (item.fallbackTo && shown(item.fallbackTo)) {
          return [{ ...item, to: item.fallbackTo }]
        }
        return []
      }),
    }))
    .filter((group) => group.items.length > 0)
}

/**
 * The path that names an entry in the owner's choice of sidebar pages: its
 * own page, even while a switched-off module sends it to its fallback.
 */
export function navKey(item: NavItem): string {
  return (
    NAV_GROUPS.flatMap((group) => group.items).find(
      (entry) => entry.label === item.label,
    )?.to ?? item.to
  )
}

/** The dashboard never leaves the sidebar, first: the way home. */
export function isSidebarFixed(item: NavItem): boolean {
  return navKey(item) === ROUTES.dashboard
}

/**
 * The computer's navigation in two lists (#1475): the pages of the sidebar,
 * the dashboard first, then those of the Menu page. `chosen` is where the
 * owner put each page and in which order (`useSidebarPages`); without it,
 * and for a page he has not placed yet, a page marked `more` is in the Menu
 * and the others in the sidebar, in the navigation's order.
 */
export function sidebarEntries(
  groups: readonly NavGroup[],
  chosen: SidebarPages | null,
): { main: NavItem[]; more: NavItem[] } {
  const items = groups.flatMap((group) => group.items)
  const placed = new Set(chosen ? [...chosen.bar, ...chosen.menu] : [])
  const listed = (keys: readonly string[]) =>
    keys.flatMap((key) =>
      items.filter((item) => navKey(item) === key && !isSidebarFixed(item)),
    )
  const fresh = items.filter(
    (item) => !isSidebarFixed(item) && !placed.has(navKey(item)),
  )
  return {
    main: [
      ...items.filter(isSidebarFixed),
      ...listed(chosen?.bar ?? []),
      ...fresh.filter((item) => !item.more),
    ],
    more: [...listed(chosen?.menu ?? []), ...fresh.filter((item) => item.more)],
  }
}

/** Every page of the navigation, in display order. */
export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap(
  (group) => group.items,
)

/**
 * The phone's tab bar (#709, the owner's « B · Le + au centre »): Accueil,
 * Budget, Opérations; the « + » sits between Budget and Opérations (the
 * owner, 2026-12-12) and « Menu » ends it (`AppTabBar`).
 */
export const PHONE_TABS: readonly NavItem[] = NAV_ITEMS.filter(
  (item) => item.tab !== undefined,
)

/** The pages without a tab: the tiles of the phone's Menu screen (#709). */
export const MENU_ITEMS: readonly NavItem[] = NAV_ITEMS.filter(
  (item) => item.tab === undefined,
)

/**
 * The tab bar's current place on `pathname`: a tab's page or its
 * sub-pages, else « Menu », which every other page is reached from (the
 * Menu screen, its tiles' pages, Réglages).
 */
export function currentPhoneTab(pathname: string): string {
  const tab = PHONE_TABS.find(
    (item) =>
      isNavEntryActive(pathname, item) ||
      (item.tab?.alsoActiveOn ?? []).some((to) =>
        isNavItemActive(pathname, to),
      ),
  )
  return tab?.to ?? ROUTES.menu
}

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
