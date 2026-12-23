import { moduleOfNotificationKind } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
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
import type { NotificationKindSettingDto } from '#/api/types.gen'
import type { SettingsTone } from '#/components/settings'

export type NotificationFamily = NotificationKindSettingDto['family']

/** The families of Réglages › Notifications (#722), in screen order. */
export const FAMILIES: Record<
  NotificationFamily,
  { label: string; icon: LucideIcon; tone: SettingsTone }
> = {
  reminders: { label: 'Rappels', icon: BellIcon, tone: 'primary' },
  budget: { label: 'Budget et soldes', icon: WalletIcon, tone: 'warning' },
  subscriptions: { label: 'Abonnements', icon: RepeatIcon, tone: 'info' },
  friends: { label: 'Entre amis', icon: UsersIcon, tone: 'success' },
  investments: {
    label: 'Placements et crypto',
    icon: ChartLineIcon,
    tone: 'muted',
  },
  security: { label: 'Sécurité', icon: ShieldIcon, tone: 'danger' },
}

export interface KindCopy {
  title: string
  /** When it comes, a few words; a reminder shows its time instead. */
  when?: string
  icon: LucideIcon
  /** What it says, as the preview shows it: never an amount. */
  example: string
}

/**
 * Each notification's name, icon and example (the owner's catalogue,
 * 2026-12-04). The API lists the kinds; one missing here is not shown.
 */
export const KINDS: Record<string, KindCopy> = {
  note_my_day: {
    title: 'Noter ma journée',
    icon: PencilLineIcon,
    example: 'Une dépense aujourd’hui ? Note-la en 10 s',
  },
  statement_to_import: {
    title: 'Relevé à importer',
    icon: UploadIcon,
    example: 'Dernier relevé au 20 novembre',
  },
  bank_consent: {
    title: 'Connexion à la banque',
    when: '7 jours avant la fin',
    icon: LandmarkIcon,
    example: 'À renouveler d’ici 7 jours',
  },
  close_month: {
    title: 'Clôturer le mois',
    icon: CalendarCheckIcon,
    example: 'Clôturer novembre',
  },
  prepare_budget: {
    title: 'Préparer le budget',
    when: 'Après la clôture',
    icon: WalletIcon,
    example: 'Préparer le budget de décembre',
  },
  to_review: {
    title: 'Opérations à revoir',
    when: 'À l’heure du résumé',
    icon: ListChecksIcon,
    example: '5 opérations à revoir',
  },
  investment_values: {
    title: 'Valeurs des placements',
    icon: ChartLineIcon,
    example: '2 placements à mettre à jour',
  },
  repayments_to_link: {
    title: 'Remboursements à lier',
    when: 'À l’heure du résumé',
    icon: HandCoinsIcon,
    example: 'Un remboursement à lier',
  },
  budget_almost_reached: {
    title: 'Budget presque atteint',
    icon: GaugeIcon,
    example: 'Courses : budget presque atteint',
  },
  budget_over: {
    title: 'Budget dépassé',
    icon: TriangleAlertIcon,
    example: 'Budget Restaurants dépassé',
  },
  ahead_of_month: {
    title: 'En avance sur le mois',
    icon: TrendingUpIcon,
    example: 'Tu dépenses plus vite que le mois',
  },
  month_end_below_threshold: {
    title: 'Fin de mois sous le seuil',
    icon: ChartLineIcon,
    example: 'Fin de mois : sous ton seuil',
  },
  envelope_filled: {
    title: 'Enveloppe remplie',
    icon: PiggyBankIcon,
    example: 'Vacances : objectif atteint',
  },
  envelope_due: {
    title: 'Échéance d’enveloppe',
    when: '15 jours avant',
    icon: CalendarClockIcon,
    example: 'Vacances : il reste 15 jours',
  },
  gift_card_expiring: {
    title: 'Carte cadeau bientôt expirée',
    when: '14 jours avant',
    icon: GiftIcon,
    example: 'Carte Noël expire dans 14 jours',
  },
  debit_tomorrow: {
    title: 'Prélèvement demain',
    icon: CalendarIcon,
    example: 'Demain : Électricité',
  },
  expected_not_arrived: {
    title: '« Prévu » pas arrivé',
    icon: ReceiptIcon,
    example: 'Assurance : pas encore passé',
  },
  price_changed: {
    title: 'Prix changé',
    icon: TagIcon,
    example: 'Streaming : le prix a changé',
  },
  subscription_detected: {
    title: 'Nouvel abonnement',
    icon: SparklesIcon,
    example: 'Un abonnement détecté',
  },
  prepaid_renewal: {
    title: 'Renouvellement prépayé',
    when: '30 jours avant',
    icon: RepeatIcon,
    example: 'Antivirus : renouvellement dans 30 j',
  },
  friend_repaid: {
    title: 'Un ami m’a remboursé',
    icon: HandCoinsIcon,
    example: 'Léa a remboursé sa part',
  },
  repayment_requested: {
    title: 'Demande de remboursement',
    icon: HandCoinsIcon,
    example: 'Hugo te demande ta part de « Week-end »',
  },
  shared_expense_added: {
    title: 'Nouvelle dépense partagée',
    icon: UsersIcon,
    example: 'Léa a ajouté « Courses » à partager',
  },
  link_requested: {
    title: 'Demande de lien',
    icon: LinkIcon,
    example: 'Hugo veut te relier dans Capi',
  },
  shared_budget_changed: {
    title: 'Budget partagé',
    icon: WalletIcon,
    example: 'Maëlys a ajouté une dépense commune',
  },
  invitation_accepted: {
    title: 'Invitation acceptée',
    icon: UserPlusIcon,
    example: 'Hugo a rejoint Capi',
  },
  crypto_prices_stale: {
    title: 'Prix crypto en retard',
    icon: BitcoinIcon,
    example: 'Prix crypto : dernière mise à jour lundi',
  },
  wallet_sync_failed: {
    title: 'Portefeuille non synchronisé',
    icon: RepeatIcon,
    example: 'Un portefeuille n’a pas pu se mettre à jour',
  },
  security_new_sign_in: {
    title: 'Nouvelle connexion',
    icon: LogInIcon,
    example: 'Nouvelle connexion sur un Mac',
  },
  security_sign_in_changed: {
    title: 'Face ID ou mot de passe',
    icon: FingerprintIcon,
    example: 'Une clé Face ID a été ajoutée',
  },
  security_token_created: {
    title: 'Jeton d’accès créé',
    icon: KeyRoundIcon,
    example: 'Un jeton d’accès a été créé',
  },
}

/** A kind's copy, `undefined` for one the web app does not know yet. */
export function kindCopy(kind: string): KindCopy | undefined {
  return Object.hasOwn(KINDS, kind) ? KINDS[kind] : undefined
}

export const DAY_NAMES = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
]
const EVERY_DAY = 0b1111111

/**
 * What « Répéter » says of a weekly reminder's days (#908): « Tous les
 * jours », « En semaine », « Le week-end », else the days' first letters
 * (« Lu Me Ve »), like the iPhone's Réveil.
 */
export function repeatLabel(days: number): string {
  if (days === EVERY_DAY) return 'Tous les jours'
  if (days === 0b0011111) return 'En semaine'
  if (days === 0b1100000) return 'Le week-end'
  return DAY_NAMES.filter((_, i) => days & (1 << i))
    .map((name) => name[0].toUpperCase() + name[1])
    .join(' ')
}

/** « 21 h », « 8 h 30 ». */
export function hourLabel(minute: number): string {
  const h = Math.floor(minute / 60)
  const m = minute % 60
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`
}

/** « Tous les jours », « Samedi », « Lun.–Ven. »… in a few words. */
export function daysLabel(days: number): string {
  if (days === EVERY_DAY) return 'tous les jours'
  if (days === 0b0011111) return 'en semaine'
  if (days === 0b1100000) return 'le week-end'
  const picked = DAY_NAMES.filter((_, i) => days & (1 << i))
  if (picked.length === 1) return `le ${picked[0]}`
  return `${picked.length} jours`
}

/** « le 1er du mois », « le 3 du mois » (#724). */
export function dayOfMonthLabel(day: number): string {
  return `le ${day === 1 ? '1er' : day} du mois`
}

/** A monthly reminder's last day: every month has it (#724). */
export const LAST_DAY_OF_MONTH = 28

/** What a #725 option says of when it goes, if it has one. */
function optionWhen(setting: NotificationKindSettingDto): string | undefined {
  if (setting.thresholdPercent !== null) {
    return `Dès ${setting.thresholdPercent} %`
  }
  if (setting.kind === 'envelope_due' && setting.delayDays !== null) {
    return `${setting.delayDays} jours avant`
  }
  if (setting.kind === 'expected_not_arrived' && setting.delayDays !== null) {
    return `Après ${setting.delayDays} jours`
  }
  return undefined
}

/** The line under a notification's name. */
export function kindLine(
  setting: NotificationKindSettingDto,
  copy: KindCopy,
): string | undefined {
  const fixed = optionWhen(setting) ?? copy.when
  const when =
    setting.reminder &&
    setting.remindAtMinute !== null &&
    setting.remindDays !== null
      ? setting.remindDayOfMonth !== null
        ? `${dayOfMonthLabel(setting.remindDayOfMonth)}, ${hourLabel(setting.remindAtMinute)}`
        : fixed
          ? `${fixed}, ${hourLabel(setting.remindAtMinute)}`
          : `${hourLabel(setting.remindAtMinute)}, ${daysLabel(setting.remindDays)}`
      : fixed
  const channel =
    setting.channel === 'email'
      ? 'Email'
      : setting.channel === 'both'
        ? 'Téléphone et email'
        : undefined
  const parts = [when, channel, setting.live ? undefined : 'bientôt'].filter(
    Boolean,
  )
  if (parts.length === 0) return undefined
  const line = parts.join(' · ')
  return line.charAt(0).toUpperCase() + line.slice(1)
}

/**
 * Whether Réglages › Notifications lists `kind` (ADR 0013, #982): never a
 * kind of a switched-off module, which is not sent either.
 */
export function isKindShown(
  kind: string,
  isOn: (id: ModuleId) => boolean,
): boolean {
  const module = moduleOfNotificationKind(kind)
  return module === undefined || isOn(module)
}
