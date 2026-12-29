import {
  ChartNoAxesColumnIcon,
  ClockIcon,
  HouseIcon,
  MessageSquareTextIcon,
  OctagonAlertIcon,
  SettingsIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/**
 * The pages of the admin's site (#1682). `/dashboard`, `/settings/account`
 * and `/settings/security` have Capi's own addresses: the shared sign-in and
 * settings rows lead there.
 */
export const ADMIN_PATHS = {
  home: '/dashboard',
  time: '/dashboard/time',
  testers: '/testers',
  feedback: '/feedback',
  usage: '/usage',
  blocks: '/blocks',
  settings: '/settings',
  refused: '/refused',
} as const
export type AdminPath = (typeof ADMIN_PATHS)[keyof typeof ADMIN_PATHS]

/** `/testers?tester=<id>`: whose panel is open. */
export interface TestersSearch {
  tester?: string
}

export interface AdminPage {
  to: AdminPath
  label: string
  icon: LucideIcon
}

export const ADMIN_PAGES = {
  home: { to: ADMIN_PATHS.home, label: 'Accueil', icon: HouseIcon },
  time: { to: ADMIN_PATHS.time, label: 'Temps passé', icon: ClockIcon },
  testers: { to: ADMIN_PATHS.testers, label: 'Testeurs', icon: UsersRoundIcon },
  feedback: {
    to: ADMIN_PATHS.feedback,
    label: 'Retours',
    icon: MessageSquareTextIcon,
  },
  usage: { to: ADMIN_PATHS.usage, label: 'Usage', icon: ChartNoAxesColumnIcon },
  blocks: { to: ADMIN_PATHS.blocks, label: 'Blocages', icon: OctagonAlertIcon },
  settings: { to: ADMIN_PATHS.settings, label: 'Réglages', icon: SettingsIcon },
} as const satisfies Record<string, AdminPage>

/** The tabs, in order; « Réglages » is the phone header's wheel, the column's end. */
export const ADMIN_TABS: readonly AdminPage[] = [
  ADMIN_PAGES.home,
  ADMIN_PAGES.testers,
  ADMIN_PAGES.feedback,
  ADMIN_PAGES.usage,
  ADMIN_PAGES.blocks,
]
