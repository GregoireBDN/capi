import {
  ChartNoAxesColumnIcon,
  ClockIcon,
  HouseIcon,
  MegaphoneIcon,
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
  messages: '/messages',
  newMessage: '/messages/new',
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

/** What « Nouveau message » asks, one question at a time (#1850). */
export const MESSAGE_STEPS = ['what', 'words', 'who', 'when'] as const
export type MessageStep = (typeof MESSAGE_STEPS)[number]

/** `/messages/new?step=who`: the browser's back goes one question back. */
export interface MessageSearch {
  step?: MessageStep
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
  messages: {
    to: ADMIN_PATHS.messages,
    label: 'Messages',
    icon: MegaphoneIcon,
  },
  newMessage: {
    to: ADMIN_PATHS.newMessage,
    label: 'Nouveau message',
    icon: MegaphoneIcon,
  },
  feedback: {
    to: ADMIN_PATHS.feedback,
    label: 'Retours',
    icon: MessageSquareTextIcon,
  },
  usage: { to: ADMIN_PATHS.usage, label: 'Usage', icon: ChartNoAxesColumnIcon },
  blocks: { to: ADMIN_PATHS.blocks, label: 'Blocages', icon: OctagonAlertIcon },
  settings: { to: ADMIN_PATHS.settings, label: 'Réglages', icon: SettingsIcon },
} as const satisfies Record<string, AdminPage>

/** The phone's tabs, in order; five fit. */
export const ADMIN_TABS: readonly AdminPage[] = [
  ADMIN_PAGES.home,
  ADMIN_PAGES.testers,
  ADMIN_PAGES.feedback,
  ADMIN_PAGES.usage,
  ADMIN_PAGES.blocks,
]

/** What a phone's header opens, « Réglages » the last thing of the column. */
export const ADMIN_HEADER: readonly AdminPage[] = [
  ADMIN_PAGES.messages,
  ADMIN_PAGES.settings,
]

/** The computer's column: the tabs, « Messages » beside the testers. */
export const ADMIN_COLUMN: readonly AdminPage[] = [
  ...ADMIN_TABS.slice(0, 2),
  ADMIN_PAGES.messages,
  ...ADMIN_TABS.slice(2),
]
