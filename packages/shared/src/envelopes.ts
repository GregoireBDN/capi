import { formatCalendarDate, formatCents, formatWholeEuros } from './money'
import { FAMILY_COLORS } from './palette'
import { plural } from './plural'

/** What these rules read of an envelope's plan (`EnvelopePlanDto`). */
export interface EnvelopePlan {
  remainingCents: number | null
  reached: boolean
  monthsLeft: number | null
  targetDatePassed: boolean
  requiredMonthlyCents: number | null
}

/** What these rules read of an envelope (`EnvelopeDetailDto`). */
export interface EnvelopeFigures {
  targetCents: number | null
  totalCents: number
  /** What it paid itself. */
  paidCents: number
  plan: EnvelopePlan
  /** Its itemised budget (#940), when it has one. */
  estimate: { totalCents: number; paidOutsideCents: number } | null
}

/**
 * « Pour quoi ? », the first screen of the creation (#428, « B. Modèle
 * d'abord »): each tile fills in the name, icon, colour and categories.
 */
export interface EnvelopeTemplate {
  key: string
  label: string
  name: string
  /** A category icon's name. */
  icon: string
  color: string
  /** Expense categories it pays for, by slug. */
  categorySlugs: readonly string[]
}

export const ENVELOPE_TEMPLATES: readonly EnvelopeTemplate[] = [
  {
    key: 'trip',
    label: 'Voyage',
    name: 'Voyage',
    icon: 'plane',
    color: FAMILY_COLORS.moving,
    categorySlugs: ['travel'],
  },
  {
    key: 'purchase',
    label: 'Un achat',
    name: 'Achat',
    icon: 'shopping-bag',
    color: FAMILY_COLORS.eating,
    categorySlugs: ['shopping'],
  },
  {
    key: 'deposit',
    label: 'Un apport',
    name: 'Apport',
    icon: 'house',
    color: FAMILY_COLORS.home,
    categorySlugs: [],
  },
  {
    key: 'safety',
    label: 'Imprévus',
    name: 'Imprévus',
    icon: 'shield',
    color: FAMILY_COLORS.bank,
    categorySlugs: [],
  },
  {
    key: 'gifts',
    label: 'Cadeaux',
    name: 'Cadeaux',
    icon: 'gift',
    color: FAMILY_COLORS.leisure,
    categorySlugs: ['gifts'],
  },
  {
    key: 'other',
    label: 'Autre',
    name: '',
    icon: 'piggy-bank',
    color: FAMILY_COLORS.other,
    categorySlugs: [],
  },
]

/** Basis points as « 22 % ». */
export function formatBasisPoints(basisPoints: number): string {
  return `${Math.round(basisPoints / 100)} %`
}

/** « Pour le 1 juil. 2027 » or « Sans échéance ». */
export function dueText(dueDate: string | null): string {
  return dueDate ? `Pour le ${formatCalendarDate(dueDate)}` : 'Sans échéance'
}

/**
 * What it takes to get there, in a few words (#428): « 221 € par mois
 * pendant 7 mois », « Il manque 800 € » without a due date, « Atteint ».
 * Null without a target.
 */
function planText(
  envelope: Pick<EnvelopeFigures, 'plan' | 'targetCents'>,
): string | null {
  const { plan, targetCents } = envelope
  if (targetCents === null) return null
  if (plan.reached) return 'Atteint'
  if (plan.targetDatePassed) {
    return `Échéance passée · il manque ${formatWholeEuros(plan.remainingCents ?? 0)}`
  }
  if (plan.requiredMonthlyCents !== null && plan.monthsLeft !== null) {
    return `${formatWholeEuros(plan.requiredMonthlyCents)} par mois pendant ${plural(plan.monthsLeft, 'mois', 'mois')}`
  }
  return `Il manque ${formatWholeEuros(plan.remainingCents ?? 0)}`
}

/**
 * The plan's line on an envelope's page: none where its talk bar already
 * says « reste » or a full bar (#1095), so only « … par mois » or a passed
 * date stays.
 */
export function pagePlanText(envelope: EnvelopeFigures): string | null {
  const { plan } = envelope
  const barSaysIt =
    envelope.estimate === null &&
    (plan.reached ||
      (!plan.targetDatePassed && plan.requiredMonthlyCents === null))
  return barSaysIt ? null : planText(envelope)
}

/** The calendar day `months` months after `today` (end of month kept). */
export function addMonthsTo(today: string, months: number): string {
  const [year, month, day] = today.split('-').map(Number)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate()
  target.setUTCDate(Math.min(day, last))
  return target.toISOString().slice(0, 10)
}

/** Month ends from `today` until `dueDate` (at least 1), as the API counts. */
export function monthsUntil(today: string, dueDate: string): number {
  const index = (date: string) => {
    const [y, m] = date.split('-').map(Number)
    return y * 12 + m
  }
  const [y, m, d] = dueDate.split('-').map(Number)
  const isMonthEnd = new Date(Date.UTC(y, m, 0)).getUTCDate() === d
  return Math.max(1, index(dueDate) - index(today) + (isMonthEnd ? 1 : 0))
}

/**
 * What to put aside each month to be there on time, « 42 € / mois pendant
 * 7 mois »; null when the plan has no monthly amount (reached, no due date,
 * date passed).
 */
export function monthlyEffort(
  envelope: Pick<EnvelopeFigures, 'plan' | 'targetCents'>,
): { monthlyCents: number; months: number } | null {
  const { plan } = envelope
  if (
    envelope.targetCents === null ||
    plan.reached ||
    plan.targetDatePassed ||
    plan.requiredMonthlyCents === null ||
    plan.monthsLeft === null
  )
    return null
  return { monthlyCents: plan.requiredMonthlyCents, months: plan.monthsLeft }
}

/** What an itemised envelope already counts: paid (any way) and held. */
export function estimateProgress(
  envelope: Pick<EnvelopeFigures, 'paidCents' | 'totalCents'>,
  estimate: { paidOutsideCents: number },
): { paid: number; held: number; done: number } {
  const paid = envelope.paidCents + estimate.paidOutsideCents
  return { paid, held: envelope.totalCents, done: paid + envelope.totalCents }
}

/** A part of an envelope's progress bar: its name over its amount. */
export interface ProgressPart {
  key: 'paid' | 'held' | 'left'
  label: string
  cents: number
}

/**
 * An envelope over its target as one bar that says it all (the owner,
 * 2027-01-01: « mets le montant dans la progression »): « Payé » when it is
 * itemised, « De côté », « Reste », each with its amount written in it. A
 * part at zero is left out; no « Reste », the goal is reached.
 */
export function progressParts(
  envelope: Pick<
    EnvelopeFigures,
    'paidCents' | 'totalCents' | 'targetCents' | 'estimate'
  >,
): ProgressPart[] {
  const { estimate } = envelope
  const target = envelope.targetCents ?? estimate?.totalCents ?? 0
  const paid = estimate ? estimateProgress(envelope, estimate).paid : 0
  const held = Math.max(envelope.totalCents, 0)
  const parts: ProgressPart[] = [
    { key: 'paid', label: 'Payé', cents: paid },
    { key: 'held', label: 'De côté', cents: held },
    { key: 'left', label: 'Reste', cents: target - paid - held },
  ]
  return parts.filter((part) => part.cents > 0)
}

/** The bar for a screen reader: « Payé 420 €, de côté 1 080 €, reste 293 € ». */
export const progressText = (parts: readonly ProgressPart[]): string =>
  [
    ...parts.map(
      ({ label, cents }) => `${label.toLowerCase()} ${formatWholeEuros(cents)}`,
    ),
    ...(parts.some((part) => part.key === 'left') ? [] : ['objectif atteint']),
  ].join(', ')

/** The big figure of an envelope's page: held, plus paid when itemised. */
export function heroCents(
  envelope: Pick<EnvelopeFigures, 'paidCents' | 'totalCents' | 'estimate'>,
): number {
  return envelope.estimate
    ? estimateProgress(envelope, envelope.estimate).done
    : envelope.totalCents
}

/** An account money can be taken from, and how much there. */
export interface MoneySource {
  accountId: string
  cents: number
}

/** The account a panel chooses by itself: the one with the most to take. */
export function likelySource<T extends MoneySource>(
  sources: readonly T[],
): T | undefined {
  return [...sources].sort((a, b) => b.cents - a.cents).at(0)
}

/**
 * Why « Ajouter » or « Retirer » cannot be saved yet, null when it can:
 * an account with something to take, an amount, no more than is there.
 */
export function moveError(
  adding: boolean,
  source: MoneySource | undefined,
  cents: number | null,
): string | null {
  const nothing = nothingToTake(adding, source)
  if (nothing || !source) return nothing
  if (cents === null || cents <= 0) return 'Indiquez un montant.'
  return tooMuch(cents, source.cents)
}

/** What the panel already says as it opens: no account has anything. */
export function nothingToTake(
  adding: boolean,
  source: MoneySource | undefined,
): string | null {
  if (source && source.cents > 0) return null
  return adding ? 'Aucun compte n’a d’argent disponible.' : 'Rien à retirer.'
}

/** More than there is to take. */
export function tooMuch(
  cents: number | null,
  availableCents: number,
): string | null {
  if (cents === null || cents <= availableCents) return null
  return `Au plus ${formatCents(availableCents)}.`
}
