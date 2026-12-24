import { addMonthsTo, monthsUntil } from './envelopes'
import { formatCents } from './money'

/** The steps of « Nouvelle enveloppe » (#428) and their choices. */
export const NAME_MAX = 100

export type Step = 'what' | 'name' | 'amount' | 'when' | 'start' | 'review'
export const STEPS: readonly Step[] = [
  'what',
  'name',
  'amount',
  'when',
  'start',
  'review',
]
export type When = '3' | '6' | '12' | 'date' | 'none'
export const WHEN_CHOICES: { key: When; label: string; months?: number }[] = [
  { key: '3', label: 'Dans 3 mois', months: 3 },
  { key: '6', label: 'Dans 6 mois', months: 6 },
  { key: '12', label: 'Dans un an', months: 12 },
  { key: 'date', label: 'Une date…' },
  { key: 'none', label: 'Pas de date' },
]

export const TITLES: Record<Step, string> = {
  what: 'Pour quoi ?',
  name: 'Son nom',
  amount: 'Un objectif ?',
  when: 'Pour quand ?',
  start: 'Déjà de côté ?',
  review: 'C’est bon ?',
}

/** Short names, under the step icons. */
export const STEP_LABELS: Record<Step, string> = {
  what: 'Pour quoi',
  name: 'Nom',
  amount: 'Montant',
  when: 'Quand',
  start: 'Déjà',
  review: 'Vérifier',
}

/** The due date chosen: in so many months, a day typed, or none. */
export function dueDateOf(
  when: When | null,
  date: string,
  today: string,
): string | null {
  if (when === null || when === 'none') return null
  return when === 'date' ? date || null : addMonthsTo(today, Number(when))
}

/** The steps shown: without a target, no due date, « Pour quand ? » is skipped (#430). */
export function stepsOf(noTarget: boolean): readonly Step[] {
  return noTarget ? STEPS.filter((step) => step !== 'when') : STEPS
}

/** What is typed so far, as far as the steps check it. */
export interface NewEnvelopeAnswers {
  name: string
  noTarget: boolean
  /** Null while nothing valid is typed. */
  targetCents: number | null
  when: When | null
  /** The day typed for « Une date… ». */
  date: string
  /** What is set aside to begin with, and the « libre » of its account. */
  startCents: number
  freeCents: number
}

/** Why each step cannot be left yet; a step without a line is fine. */
export function stepErrors(
  answers: NewEnvelopeAnswers,
  today: string,
): Partial<Record<Step, string>> {
  const { noTarget, targetCents, when, date } = answers
  const errors: Partial<Record<Step, string>> = {}
  if (answers.name.trim() === '') errors.name = 'Indiquez un nom.'
  if (!noTarget && (targetCents === null || targetCents <= 0))
    errors.amount = 'Indiquez un montant.'
  if (when === null) errors.when = 'Choisissez une échéance.'
  else if (when === 'date' && (!date || date <= today))
    errors.when = 'Choisissez une date à venir.'
  if (answers.startCents > answers.freeCents)
    errors.start = `Au plus ${formatCents(answers.freeCents)} sur ce compte.`
  return errors
}

/**
 * What to put aside each month to hold the target on `due`, once what is
 * already set aside is counted; null without a target.
 */
export function monthlyNeed(
  answers: Pick<NewEnvelopeAnswers, 'targetCents' | 'startCents'>,
  today: string,
  due: string,
): number | null {
  if (!answers.targetCents) return null
  return Math.ceil(
    Math.max(0, answers.targetCents - answers.startCents) /
      monthsUntil(today, due),
  )
}
