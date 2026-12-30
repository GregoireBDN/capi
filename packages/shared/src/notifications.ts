import { moduleOfNotificationKind } from './modules'
import type { ModuleId } from './modules'

/**
 * Réglages › Notifications (#722): the words and the rules the web page and
 * the phone app share. Each draws its own icons.
 */
export type NotificationFamily =
  | 'reminders'
  | 'budget'
  | 'subscriptions'
  | 'friends'
  | 'investments'
  | 'security'

/** The families, in screen order. */
export const FAMILY_WORDS: Record<NotificationFamily, { label: string }> = {
  reminders: { label: 'Rappels' },
  budget: { label: 'Budget' },
  subscriptions: { label: 'Abonnements' },
  friends: { label: 'Amis' },
  investments: { label: 'Placements' },
  security: { label: 'Sécurité' },
}

export type NotificationChannel = 'push' | 'email' | 'both'

/** What the rules read of one notification's setting, as the API gives it. */
export interface KindSetting {
  kind: string
  enabled: boolean
  /** Always on (security). */
  locked: boolean
  channel: NotificationChannel
  live: boolean
  reminder: boolean
  remindAtMinute: number | null
  remindDays: number | null
  remindDayOfMonth: number | null
  thresholdPercent: number | null
  delayDays: number | null
}

export interface KindWords {
  title: string
  /** Its name on its row, under its subject; the panel has the whole one. */
  short?: string
  /** When it comes, in two or three words, where nothing sets it. */
  when?: string
  /** What it says, as the preview shows it: never an amount. */
  example: string
}

/**
 * Each notification's name and example (the owner's catalogue, 2026-12-04).
 * The API lists the kinds; one missing here is not shown.
 */
export const KIND_WORDS: Record<string, KindWords> = {
  note_my_day: {
    title: 'Noter ma journée',
    example: 'Une dépense aujourd’hui ? Note-la en 10 s',
  },
  statement_to_import: {
    title: 'Relevé à importer',
    example: 'Dernier relevé au 20 novembre',
  },
  bank_consent: {
    title: 'Connexion à la banque',
    short: 'Ma banque',
    when: '7 j avant',
    example: 'À renouveler d’ici 7 jours',
  },
  close_month: {
    title: 'Clôturer le mois',
    example: 'Clôturer novembre',
  },
  prepare_budget: {
    title: 'Préparer le budget',
    when: 'Après la clôture',
    example: 'Préparer le budget de décembre',
  },
  to_review: {
    title: 'Opérations à revoir',
    when: 'Au résumé',
    example: '5 opérations à revoir',
  },
  investment_values: {
    title: 'Valeurs des placements',
    short: 'Mes valeurs',
    example: '2 placements à mettre à jour',
  },
  repayments_to_link: {
    title: 'Remboursements à lier',
    short: 'Remboursements',
    when: 'Au résumé',
    example: 'Un remboursement à lier',
  },
  budget_almost_reached: {
    title: 'Budget presque atteint',
    short: 'Presque atteint',
    example: 'Courses : budget presque atteint',
  },
  budget_over: {
    title: 'Budget dépassé',
    short: 'Dépassé',
    example: 'Budget Restaurants dépassé',
  },
  ahead_of_month: {
    title: 'En avance sur le mois',
    short: 'En avance',
    example: 'Tu dépenses plus vite que le mois',
  },
  month_end_below_threshold: {
    title: 'Fin de mois sous le seuil',
    short: 'Fin de mois',
    example: 'Fin de mois : sous ton seuil',
  },
  envelope_filled: {
    title: 'Enveloppe remplie',
    example: 'Vacances : objectif atteint',
  },
  envelope_due: {
    title: 'Échéance d’enveloppe',
    short: 'Bientôt l’échéance',
    when: '15 j avant',
    example: 'Vacances : il reste 15 jours',
  },
  gift_card_expiring: {
    title: 'Carte cadeau bientôt expirée',
    short: 'Carte cadeau',
    when: '14 j avant',
    example: 'Carte Noël expire dans 14 jours',
  },
  debit_tomorrow: {
    title: 'Prélèvement demain',
    short: 'Prélèvement',
    when: 'La veille',
    example: 'Demain : Électricité',
  },
  expected_not_arrived: {
    title: '« Prévu » pas arrivé',
    short: 'Pas encore passé',
    example: 'Assurance : pas encore passé',
  },
  price_changed: {
    title: 'Prix changé',
    example: 'Streaming : le prix a changé',
  },
  subscription_detected: {
    title: 'Nouvel abonnement',
    example: 'Un abonnement détecté',
  },
  prepaid_renewal: {
    title: 'Renouvellement prépayé',
    short: 'À renouveler',
    when: '30 j avant',
    example: 'Antivirus : renouvellement dans 30 j',
  },
  friend_repaid: {
    title: 'Un ami m’a remboursé',
    short: 'On me rembourse',
    example: 'Léa a remboursé sa part',
  },
  repayment_requested: {
    title: 'Demande de remboursement',
    short: 'Ma part demandée',
    example: 'Hugo te demande ta part de « Week-end »',
  },
  shared_expense_added: {
    title: 'Nouvelle dépense partagée',
    short: 'Dépense ajoutée',
    example: 'Léa a ajouté « Courses » à partager',
  },
  link_requested: {
    title: 'Demande de lien',
    example: 'Hugo veut te relier dans Capi',
  },
  shared_budget_changed: {
    title: 'Budget partagé',
    example: 'Maëlys a ajouté une dépense commune',
  },
  invitation_accepted: {
    title: 'Invitation acceptée',
    example: 'Hugo a rejoint Capi',
  },
  crypto_prices_stale: {
    title: 'Prix crypto en retard',
    short: 'Prix crypto',
    example: 'Prix crypto : dernière mise à jour lundi',
  },
  wallet_sync_failed: {
    title: 'Portefeuille non synchronisé',
    short: 'Portefeuille',
    example: 'Un portefeuille n’a pas pu se mettre à jour',
  },
  security_new_sign_in: {
    title: 'Nouvelle connexion',
    example: 'Nouvelle connexion sur un Mac',
  },
  security_sign_in_changed: {
    title: 'Mot de passe et connexion',
    example: 'Connexion sans mot de passe ajoutée',
  },
  security_token_created: {
    title: 'Jeton d’accès créé',
    short: 'Outil connecté',
    example: 'Un jeton d’accès a été créé',
  },
}

/** A kind's copy, `undefined` for one the apps do not know yet. */
export function kindWords(kind: string): KindWords | undefined {
  return Object.hasOwn(KIND_WORDS, kind) ? KIND_WORDS[kind] : undefined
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
const WEEKDAYS = 0b0011111
const WEEKEND = 0b1100000

/**
 * What « Répéter » says of a weekly reminder's days (#908): « Tous les
 * jours », « En semaine », « Le week-end », else the days' first letters
 * (« Lu Me Ve »), like the iPhone's Réveil.
 */
export function repeatLabel(days: number): string {
  if (days === EVERY_DAY) return 'Tous les jours'
  if (days === WEEKDAYS) return 'En semaine'
  if (days === WEEKEND) return 'Le week-end'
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

/** « le 1er du mois », « le 3 du mois » (#724). */
export function dayOfMonthLabel(day: number): string {
  return `le ${day === 1 ? '1er' : day} du mois`
}

/** A monthly reminder's last day: every month has it (#724). */
export const LAST_DAY_OF_MONTH = 28

/** What a #725 option says of when it goes, if it has one. */
function optionWhen(setting: KindSetting): string | undefined {
  if (setting.thresholdPercent !== null) {
    return `Dès ${setting.thresholdPercent} %`
  }
  if (setting.kind === 'envelope_due' && setting.delayDays !== null) {
    return `${setting.delayDays} j avant`
  }
  if (setting.kind === 'expected_not_arrived' && setting.delayDays !== null) {
    return `Après ${setting.delayDays} j`
  }
  return undefined
}

/** « 21 h » every day, « Samedi », « En semaine », « 3 jours », « Le 3 ». */
function reminderWhen(setting: KindSetting): string | undefined {
  const { remindAtMinute, remindDays, remindDayOfMonth } = setting
  if (!setting.reminder || remindAtMinute === null || remindDays === null)
    return undefined
  if (remindDayOfMonth !== null)
    return `Le ${remindDayOfMonth === 1 ? '1er' : remindDayOfMonth}`
  if (remindDays === EVERY_DAY) return hourLabel(remindAtMinute)
  const picked = DAY_NAMES.filter((_, i) => remindDays & (1 << i))
  if (picked.length === 1)
    return picked[0][0].toUpperCase() + picked[0].slice(1)
  if (remindDays === WEEKDAYS || remindDays === WEEKEND)
    return repeatLabel(remindDays)
  return `${picked.length} jours`
}

/**
 * What a notification says on its row's right (#1645): « Non » while off,
 * else when it comes, else « Oui ». Security, always on, says nothing.
 */
export function kindValue(setting: KindSetting, copy: KindWords): string {
  if (setting.locked) return ''
  if (!setting.enabled) return 'Non'
  if (!setting.live) return 'Bientôt'
  return optionWhen(setting) ?? copy.when ?? reminderWhen(setting) ?? 'Oui'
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

/** « Où »: the three ways a notification goes. */
export const CHANNEL_WORDS: Record<NotificationChannel, string> = {
  push: 'Téléphone',
  email: 'Email',
  both: 'Les deux',
}

/** « Budget presque atteint »'s threshold, in percent (#725, #910). */
export const PERCENT_MIN = 50
export const PERCENT_MAX = 95
export const PERCENT_STEP = 5
/** The delays each kind offers, in days (#725, #909). */
export const DELAY_DAYS: Partial<Record<string, readonly number[]>> = {
  envelope_due: [3, 7, 15, 30, 60],
  expected_not_arrived: [1, 3, 5, 7, 10],
}
export const DELAY_LABEL: Record<string, string> = {
  envelope_due: 'Avant',
  expected_not_arrived: 'Après',
}
/** « Relevé à importer »'s delays and « Opérations à revoir »'s thresholds (#724). */
export const STALE_AFTER_CHOICES = [7, 14, 21, 30, 60] as const
export const MIN_COUNTS = [1, 10] as const

/** What « Envoyer un essai » answers, said to the user. */
export const TEST_PUSH_WORDS = {
  sent: 'Essai envoyé',
  gone: 'Notifications coupées : réactivez-les',
  failed: 'L’essai n’est pas parti, réessayez',
  unknown_device: 'Notifications coupées : réactivez-les',
  off: 'Pas encore prêt pour l’app',
} as const
