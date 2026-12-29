import type { NotificationChannel, NotificationFamily } from './notifications'
import { CHANNEL_WORDS, hourLabel } from './notifications'
import type { GlyphName } from './phosphor.gen'

/**
 * Réglages › Notifications by subject (#1645, the owner's « Cinq
 * interrupteurs », 2026-12-29): one switch a subject, what is in it one tap
 * away. The web page and the phone app draw the same rows.
 */
export const SUBJECTS: Record<
  NotificationFamily,
  { glyph: GlyphName; line: string }
> = {
  reminders: { glyph: 'calendar-check', line: 'Relevé, clôture du mois' },
  budget: { glyph: 'chart-pie-slice', line: 'Dépassé, fin de mois' },
  subscriptions: { glyph: 'repeat', line: 'Prix, renouvellement' },
  friends: { glyph: 'users', line: 'Demandes, partages' },
  investments: { glyph: 'plant', line: 'Valeurs à mettre à jour' },
  security: { glyph: 'shield-check', line: 'Toujours activé' },
}

export const isSubject = (family: string): family is NotificationFamily =>
  Object.hasOwn(SUBJECTS, family)

/** A subject is on while one of its notifications is. */
export const isSubjectOn = (kinds: readonly { enabled: boolean }[]): boolean =>
  kinds.some((kind) => kind.enabled)

/** « When and where »: its rows, in screen order. */
export const DELIVERY = {
  quiet: { label: 'Ne pas déranger', glyph: 'moon' },
  digest: { label: 'Résumé du jour', glyph: 'list-checks' },
  channel: { label: 'Recevoir par', glyph: 'paper-plane-tilt' },
  devices: { label: 'Appareils', glyph: 'devices' },
} as const satisfies Record<string, { label: string; glyph: GlyphName }>

export type DeliveryRow = keyof typeof DELIVERY

/** The one way they all go, `null` when they differ. Security keeps its own. */
export function commonChannel(
  kinds: readonly { channel: NotificationChannel; locked: boolean }[],
): NotificationChannel | null {
  const ways = new Set(kinds.filter((k) => !k.locked).map((k) => k.channel))
  return ways.size === 1 ? [...ways][0] : null
}

/** What each row of « Quand et où » says on its right. */
export function deliveryWords(
  settings: {
    quietHoursEnabled: boolean
    quietStartMinute: number
    quietEndMinute: number
    digestEnabled: boolean
    digestMinute: number
    kinds: readonly { channel: NotificationChannel; locked: boolean }[]
  },
  devices: number | undefined,
): Record<DeliveryRow, string> {
  const channel = commonChannel(settings.kinds)
  return {
    quiet: settings.quietHoursEnabled
      ? `${hourLabel(settings.quietStartMinute)} à ${hourLabel(settings.quietEndMinute)}`
      : 'Non',
    digest: settings.digestEnabled ? hourLabel(settings.digestMinute) : 'Non',
    channel: channel ? CHANNEL_WORDS[channel] : 'Mixte',
    devices:
      devices === undefined ? '' : devices === 0 ? 'Aucun' : `${devices}`,
  }
}
