import {
  ArrowDownToLine,
  Ban,
  CirclePlay,
  EyeOff,
  House,
  Inbox,
  RefreshCw,
  Search,
  Sparkles,
  Waves,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { SECTION_TONES } from '@capi/shared/tones'
import { mix } from '#/lib/theme'
import type { Tone } from '#/lib/theme'

/** Where an item goes on the page, and how its section is drawn. */
export interface PageSection {
  title: string
  /** The colour of its marks. */
  tone: Tone
  icon: LucideIcon
}

/** An item's coloured card in a panel: deep enough for white text (#1218). */
export const cardFill = (color: string) => mix(color, '#000000', 0.8)

/**
 * Every section of Abonnements, its icon and the colour of its marks: one
 * blue for the whole page (#1878), green for the incomes of Salaire.
 */
export const SECTIONS = {
  todo: { title: 'À vérifier', tone: 'primary', icon: Inbox },
  renew: { title: 'À renouveler', tone: 'primary', icon: RefreshCw },
  news: { title: 'Nouveaux', tone: 'primary', icon: Sparkles },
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
  ended: { title: 'Résiliés', tone: 'primary', icon: Ban },
  dismissed: { title: 'Ignorés', tone: 'primary', icon: EyeOff },
} satisfies Record<string, PageSection>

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
