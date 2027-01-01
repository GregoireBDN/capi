import { FREE } from '@capi/shared/account-envelopes'
import { envelopeShade } from '@capi/shared/envelope-shades'
import { ArrowLeftRight } from 'lucide-react-native'
import { categoryIcon } from '#/lib/icons'
import { mix } from '#/lib/theme'
import type { Theme } from '#/lib/theme'

/** The blue of the envelope at `index` where several share a bar or gauge. */
export function shadeColor(index: number, theme: Theme): string {
  const { share, base } = envelopeShade(index)
  return mix(theme.primary, base === 'black' ? '#000000' : '#ffffff', share)
}

/** An envelope's icon and the blue: on a money panel's card, in a list. */
export function envelopeBadge(envelope: { icon: string | null }, theme: Theme) {
  return {
    icon: categoryIcon(envelope.icon ?? 'piggy-bank'),
    color: theme.primary,
  }
}

/** The money of an account that is in no envelope, as one of its choices. */
export const LIBRE = { value: FREE, label: 'Libre', icon: ArrowLeftRight }
