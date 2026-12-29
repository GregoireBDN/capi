import {
  ArrowDownToLine,
  Ban,
  CirclePlay,
  EyeOff,
  House,
  Inbox,
  RefreshCw,
  Search,
  Waves,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { SECTION_TONES } from '@capi/shared/tones'
import type { Tone } from '#/lib/theme'

/** Where an item goes on the page, and how its section is drawn. */
export interface BandSection {
  title: string
  /** The section's colour: its band, its marks, its bars. */
  tone: Tone
  icon: LucideIcon
}

/**
 * Every section of Abonnements, its colour and its icon (#1218): one colour
 * per section, never per item.
 */
export const SECTIONS = {
  renew: { title: 'À renouveler', tone: 'chart4', icon: RefreshCw },
  news: { title: 'Nouveaux', tone: 'primary', icon: Inbox },
  unfollowed: {
    title: 'Pas suivis',
    tone: SECTION_TONES.subscription,
    icon: Search,
  },
  subscription: {
    title: 'Abonnements',
    tone: SECTION_TONES.subscription,
    icon: CirclePlay,
  },
  fixed: { title: 'Charges fixes', tone: SECTION_TONES.fixed, icon: House },
  variable: {
    title: 'Charges variables',
    tone: SECTION_TONES.variable,
    icon: Waves,
  },
  incomes: {
    title: 'Revenus',
    tone: SECTION_TONES.incomes,
    icon: ArrowDownToLine,
  },
  ended: { title: 'Résiliés', tone: 'muted', icon: Ban },
  dismissed: { title: 'Ignorés', tone: 'muted', icon: EyeOff },
} satisfies Record<string, BandSection>

/** The colour of an item's own section: its mark in a panel. */
export function toneOf(item: {
  direction: 'debit' | 'credit'
  isSubscription: boolean
  isFixedCost: boolean
}): Tone {
  if (item.direction === 'credit') return SECTIONS.incomes.tone
  if (item.isSubscription) return SECTION_TONES.subscription
  return item.isFixedCost ? SECTION_TONES.fixed : SECTION_TONES.variable
}
