import { FREE } from '@capi/shared/account-envelopes'
import { ArrowLeftRight } from 'lucide-react-native'
import { categoryIcon } from '#/lib/icons'
import type { Theme } from '#/lib/theme'

/** An envelope's icon and colour: on a money panel's card, in a list. */
export function envelopeBadge(
  envelope: { icon: string | null; color: string | null },
  theme: Theme,
) {
  return {
    icon: categoryIcon(envelope.icon ?? 'piggy-bank'),
    color: envelope.color ?? theme.primary,
  }
}

/** The money of an account that is in no envelope, as one of its choices. */
export const LIBRE = { value: FREE, label: 'Libre', icon: ArrowLeftRight }
