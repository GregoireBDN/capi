import { FAMILY_WORDS, KIND_WORDS } from '@capi/shared/notifications'
import type { KindWords, NotificationFamily } from '@capi/shared/notifications'
import {
  GiftIcon,
  BellIcon,
  BitcoinIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CalendarIcon,
  ChartLineIcon,
  FingerprintIcon,
  GaugeIcon,
  HandCoinsIcon,
  KeyRoundIcon,
  LandmarkIcon,
  LinkIcon,
  ListChecksIcon,
  LogInIcon,
  PencilLineIcon,
  PiggyBankIcon,
  ReceiptIcon,
  RepeatIcon,
  ShieldIcon,
  SparklesIcon,
  TagIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
  UploadIcon,
  UserPlusIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SettingsTone } from '#/components/settings'

const FAMILY_ICONS: Record<NotificationFamily, LucideIcon> = {
  reminders: BellIcon,
  budget: WalletIcon,
  subscriptions: RepeatIcon,
  friends: UsersIcon,
  investments: ChartLineIcon,
  security: ShieldIcon,
}

/** The families of Réglages › Notifications (#722), in screen order. */
export const FAMILIES = Object.fromEntries(
  (Object.keys(FAMILY_WORDS) as NotificationFamily[]).map((family) => [
    family,
    {
      ...FAMILY_WORDS[family],
      tone: FAMILY_WORDS[family].tone satisfies SettingsTone,
      icon: FAMILY_ICONS[family],
    },
  ]),
) as Record<
  NotificationFamily,
  { label: string; icon: LucideIcon; tone: SettingsTone }
>

export type KindCopy = KindWords & { icon: LucideIcon }

/** Each notification's icon; its words are `@capi/shared/notifications`. */
const KIND_ICONS: Record<string, LucideIcon> = {
  note_my_day: PencilLineIcon,
  statement_to_import: UploadIcon,
  bank_consent: LandmarkIcon,
  close_month: CalendarCheckIcon,
  prepare_budget: WalletIcon,
  to_review: ListChecksIcon,
  investment_values: ChartLineIcon,
  repayments_to_link: HandCoinsIcon,
  budget_almost_reached: GaugeIcon,
  budget_over: TriangleAlertIcon,
  ahead_of_month: TrendingUpIcon,
  month_end_below_threshold: ChartLineIcon,
  envelope_filled: PiggyBankIcon,
  envelope_due: CalendarClockIcon,
  gift_card_expiring: GiftIcon,
  debit_tomorrow: CalendarIcon,
  expected_not_arrived: ReceiptIcon,
  price_changed: TagIcon,
  subscription_detected: SparklesIcon,
  prepaid_renewal: RepeatIcon,
  friend_repaid: HandCoinsIcon,
  repayment_requested: HandCoinsIcon,
  shared_expense_added: UsersIcon,
  link_requested: LinkIcon,
  shared_budget_changed: WalletIcon,
  invitation_accepted: UserPlusIcon,
  crypto_prices_stale: BitcoinIcon,
  wallet_sync_failed: RepeatIcon,
  security_new_sign_in: LogInIcon,
  security_sign_in_changed: FingerprintIcon,
  security_token_created: KeyRoundIcon,
}

/** Each notification's name, icon and example. */
export const KINDS: Record<string, KindCopy> = Object.fromEntries(
  Object.entries(KIND_WORDS)
    .filter(([kind]) => Object.hasOwn(KIND_ICONS, kind))
    .map(([kind, words]) => [kind, { ...words, icon: KIND_ICONS[kind] }]),
)

/** A kind's copy, `undefined` for one the web app does not know yet. */
export function kindCopy(kind: string): KindCopy | undefined {
  return Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined
}
