import { centsToInput } from './amounts'
import { currentMonth, formatMonth, formatShortMonth } from './calendar'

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

/** « à partir de janvier 2027 », « à partir d’avril 2027 »: what a saved or ended plan says. */
export function planSince(from: string): string {
  const month = formatMonth(from).toLowerCase()
  return /^[aeiouy]/.test(month)
    ? `à partir d’${month}`
    : `à partir de ${month}`
}

/** « dès janvier 2027 »: the same in a toast, where every word counts. */
export const planFrom = (from: string): string =>
  `dès ${formatMonth(from).toLowerCase()}`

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

/** What a budget month says of its categories, on both apps. */
interface MonthHeld {
  items: readonly { categoryId: string; spentCents: number }[]
  unbudgeted: {
    categoryCount: number
    /** The biggest ones only. */
    top: readonly { categoryId: string | null; spentCents: number }[]
  }
  income: {
    items: readonly { categoryId: string; receivedCents: number | null }[]
  }
}

/**
 * What a plan's category already holds in the month shown, spent or
 * received, under the amount being set (#1691). null when it is not known, or
 * when the amount starts later: it is not about that month.
 */
export function heldByPlan(
  month: MonthHeld & { month: string },
  plan: { kind: PlanKind; categoryId: string | undefined; from: string },
): number | null {
  const own = (one: { categoryId: string | null }) =>
    one.categoryId === plan.categoryId
  if (!plan.categoryId || plan.from > month.month) return null
  if (plan.kind === 'income') {
    const line = month.income.items.find(own)
    return line ? (line.receivedCents ?? 0) : null
  }
  const { categoryCount, top } = month.unbudgeted
  const spent = (month.items.find(own) ?? top.find(own))?.spentCents
  return spent ?? (categoryCount > top.length ? null : 0)
}

/**
 * What the category usually is: the average spent on it, or, for an income
 * without a plan, its known credits. null without any.
 */
export function usualOf(
  items:
    | readonly {
        categoryId: string
        suggestedCents: number
        currentPlannedCents?: number | null
      }[]
    | undefined,
  categoryId: string | undefined,
): number | null {
  const own = items?.find((item) => item.categoryId === categoryId)
  // An income with a plan is « suggested » that very plan.
  if (!own || (own.currentPlannedCents ?? null) !== null) return null
  return own.suggestedCents
}
