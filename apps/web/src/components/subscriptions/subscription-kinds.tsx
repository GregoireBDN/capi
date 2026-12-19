import {
  BriefcaseIcon,
  CloudIcon,
  DumbbellIcon,
  MusicIcon,
  NewspaperIcon,
  ShapesIcon,
  TvIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { RecurringItemDto } from '#/api/types.gen'
import { guessSubscriptionKind } from './kind-guess'

export type SubscriptionKind = NonNullable<RecurringItemDto['subscriptionKind']>

/**
 * What a subscription is (#1226), in the order the sheet offers them: its
 * name and its icon. « Autre » last.
 */
export const SUBSCRIPTION_KINDS: readonly {
  key: SubscriptionKind
  label: string
  /** Its name on a tile of the sheet, whole down to a 320px phone. */
  short: string
  icon: ReactNode
}[] = [
  {
    key: 'entertainment',
    label: 'Divertissement',
    short: 'Vidéo',
    icon: <TvIcon />,
  },
  { key: 'music', label: 'Musique', short: 'Musique', icon: <MusicIcon /> },
  {
    key: 'productivity',
    label: 'Productivité',
    short: 'Outils',
    icon: <BriefcaseIcon />,
  },
  {
    key: 'cloud',
    label: 'Stockage / cloud',
    short: 'Cloud',
    icon: <CloudIcon />,
  },
  { key: 'sport', label: 'Sport', short: 'Sport', icon: <DumbbellIcon /> },
  { key: 'press', label: 'Presse', short: 'Presse', icon: <NewspaperIcon /> },
  { key: 'other', label: 'Autre', short: 'Autre', icon: <ShapesIcon /> },
]

export function subscriptionKindInfo(key: SubscriptionKind) {
  return SUBSCRIPTION_KINDS.find((kind) => kind.key === key)!
}

/** The owner's kind, else the one guessed from the name, else « Autre ». */
export function subscriptionKindOf(
  item: Pick<RecurringItemDto, 'subscriptionKind' | 'name' | 'icon'>,
): SubscriptionKind {
  return item.subscriptionKind ?? guessSubscriptionKind(item) ?? 'other'
}
