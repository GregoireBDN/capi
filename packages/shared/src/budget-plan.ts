import { centsToInput } from './amounts'
import { currentMonth, formatMonth, formatShortMonth } from './calendar'
import { formatCents, formatWholeEuros } from './money'

/**
 * A budget or a planned income as a plan to set: the one form both apps
 * show (#1265), and the lines « Proposer les objectifs / les revenus »
 * offer. The page's own rules are in `budget.ts`.
 */

/* ---------------------------------------------------------------------------
 * One form for a budget and a planned income (#1265)
 * ------------------------------------------------------------------------- */

export const NOTE_MAX = 500
/** How far ahead a new amount can start. */
export const MONTHS_AHEAD = 12
/** Full months averaged by « Proposer les objectifs ». */
export const SUGGEST_MONTHS = 3

/** The words and the step of each kind of plan. */
export const PLAN_WORDS = {
  expense: {
    add: 'Nouveau budget',
    amount: 'Objectif par mois',
    stepCents: 10_00,
    stopName: 'Supprimer ce budget',
    confirm: 'Supprimer le budget',
    ask: (name: string) => `Supprimer le budget ${name}\u00a0?`,
    gone: 'Plus d’objectif',
  },
  income: {
    add: 'Nouveau revenu prévu',
    amount: 'Prévu par mois',
    stepCents: 50_00,
    stopName: 'Supprimer ce revenu prévu',
    confirm: 'Supprimer',
    ask: (name: string) => `Supprimer le revenu prévu ${name}\u00a0?`,
    gone: 'Plus de revenu prévu',
  },
} as const

export type PlanKind = keyof typeof PLAN_WORDS

/** The category a plan is about. */
export interface PlanCategory {
  id: string
  name: string
  color: string | null
  icon: string | null
}

/** What the form opens on: a budget, a planned income or the salary. */
export interface Plan<TCategory extends PlanCategory = PlanCategory> {
  /** `expense`: a spending target; `income`: a planned income (#315). */
  kind: PlanKind
  /** The month it applies from, until « À partir de » changes it. */
  month: string
  /** Absent when adding one: its category is chosen first. */
  category?: TCategory
  /** The amount in effect; absent when there is none yet. */
  amountCents?: number
  note?: string | null
  /** « Suivre sur l'accueil » (expenses only). */
  tracked?: boolean
}

export interface PlanDraft<TCategory extends PlanCategory = PlanCategory> {
  category: TCategory | null
  /** As typed. */
  amount: string
  from: string
  note: string
  tracked: boolean
}

export function planDraftOf<TCategory extends PlanCategory>(
  plan: Plan<TCategory>,
): PlanDraft<TCategory> {
  return {
    category: plan.category ?? null,
    amount:
      plan.amountCents === undefined ? '' : centsToInput(plan.amountCents),
    from: plan.month,
    note: plan.note ?? '',
    tracked: plan.tracked ?? false,
  }
}

/** « à partir de janvier 2027 », what a saved or ended plan says. */
export const planSince = (from: string) =>
  `à partir de ${formatMonth(from).toLowerCase()}`

/** « déc. », « janv. 27 » in another year: whole at 320px. */
export function planStartName(
  month: string,
  today: string = currentMonth(),
): string {
  const [name, year] = formatShortMonth(month).split(' ')
  return month.slice(0, 4) === today.slice(0, 4)
    ? name
    : `${name} ${year.slice(2)}`
}

interface Categorised {
  id: string
  name: string
  kind: string
  archivedAt?: string | null
}

/** The categories without a plan yet, by name: those a new one can take. */
export function freeCategories<T extends Categorised>(
  categories: readonly T[],
  planned: Iterable<string>,
): { expense: T[]; income: T[] } {
  const taken = new Set(planned)
  const free = categories
    .filter((c) => !c.archivedAt && !taken.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return {
    expense: free.filter((c) => c.kind === 'expense'),
    income: free.filter((c) => c.kind === 'income'),
  }
}

/* ---------------------------------------------------------------------------
 * Proposer les objectifs, les revenus
 * ------------------------------------------------------------------------- */

/**
 * What a prepared target is made of (#999), in words: its fixed charges,
 * the average of the rest, the target in effect.
 */
export function preparedWords(item: {
  fixedCents: number
  restCents: number
  currentTargetCents: number | null
}): string[] {
  return [
    item.fixedCents > 0 && `${formatWholeEuros(item.fixedCents)} fixes`,
    // Without fixed charges the amount is the average: nothing to add.
    item.fixedCents > 0 &&
      item.restCents > 0 &&
      `${formatWholeEuros(item.restCents)} en moyenne`,
    item.currentTargetCents !== null &&
      `actuel ${formatWholeEuros(item.currentTargetCents)}`,
  ].filter((word): word is string => Boolean(word))
}

/** Where a suggested income comes from, in words. */
export function incomeSourceText(item: {
  currentPlannedCents: number | null
  sources: readonly string[]
}): string {
  if (item.currentPlannedCents !== null) {
    return `Déjà prévu : ${formatCents(item.currentPlannedCents)} (reporté)`
  }
  return `D’après ${item.sources.join(', ')}`
}
