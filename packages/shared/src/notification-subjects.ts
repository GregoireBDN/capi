import type { NotificationChannel, NotificationFamily } from './notifications'
import { CHANNEL_WORDS, hourLabel } from './notifications'
import type { GlyphName } from './phosphor.gen'

/**
 * Réglages › Notifications by subject (#1645, the owner's « Cinq
 * interrupteurs », 2026-12-29): one switch a subject, what is in it one tap
 * away. The web page and the phone app draw the same rows.
 */
export const SUBJECTS: Record<NotificationFamily, { glyph: GlyphName }> = {
  reminders: { glyph: 'calendar-check' },
  budget: { glyph: 'chart-pie-slice' },
  subscriptions: { glyph: 'repeat' },
  friends: { glyph: 'users' },
  investments: { glyph: 'plant' },
  security: { glyph: 'shield-check' },
}

/** What security says instead of a switch. */
export const ALWAYS_ON = 'Toujours activé'

/** Each notification's own icon, on its row. */
const KIND_GLYPHS: Record<string, GlyphName> = {
  note_my_day: 'pencil-simple',
  statement_to_import: 'file-arrow-down',
  bank_consent: 'bank',
  close_month: 'calendar-check',
  prepare_budget: 'chart-pie-slice',
  to_review: 'list-magnifying-glass',
  investment_values: 'chart-line-up',
  repayments_to_link: 'hand-coins',
  budget_almost_reached: 'gauge',
  budget_over: 'warning',
  ahead_of_month: 'trend-up',
  month_end_below_threshold: 'chart-line-down',
  envelope_filled: 'piggy-bank',
  envelope_due: 'hourglass-medium',
  gift_card_expiring: 'gift',
  debit_tomorrow: 'calendar-dot',
  expected_not_arrived: 'clock',
  price_changed: 'tag',
  subscription_detected: 'repeat',
  prepaid_renewal: 'arrows-clockwise',
  friend_repaid: 'hand-coins',
  repayment_requested: 'hand-withdraw',
  shared_expense_added: 'receipt',
  link_requested: 'link',
  shared_budget_changed: 'chart-pie-slice',
  invitation_accepted: 'user-check',
  crypto_prices_stale: 'currency-btc',
  wallet_sync_failed: 'wallet',
  security_new_sign_in: 'sign-in',
  security_sign_in_changed: 'fingerprint',
  security_token_created: 'key',
}

/** A notification's icon; the bell for one the apps do not know yet. */
export const kindGlyph = (kind: string): GlyphName =>
  Object.hasOwn(KIND_GLYPHS, kind) ? KIND_GLYPHS[kind] : 'bell'

export const isSubject = (family: string): family is NotificationFamily =>
  Object.hasOwn(SUBJECTS, family)

/** A subject is on while one of its notifications is. */
export const isSubjectOn = (kinds: readonly { enabled: boolean }[]): boolean =>
  kinds.some((kind) => kind.enabled)

/** On a subject's right: « 4 activées », « Non » while it is off. */
export function onCount(kinds: readonly { enabled: boolean }[]): string {
  const on = kinds.filter((kind) => kind.enabled).length
  return on === 0 ? 'Non' : `${on} activée${on > 1 ? 's' : ''}`
}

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
