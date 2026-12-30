import { everyWords } from './subscription-follow'
import { formatMonth } from './calendar'
import { formatBudgetAmount, formatCents, formatWholeEuros } from './money'

/**
 * The Budget page's rules, shared by the web app and the phone app: what a
 * line says, which lines are fixed, what the big figure counts. Each declares
 * the few fields it reads; both apps' DTOs fit them.
 */

/* ---------------------------------------------------------------------------
 * Dépenses prévues
 * ------------------------------------------------------------------------- */

export interface BudgetLine {
  categoryId: string
  targetCents: number
  spentCents: number
  spentExcludingOneOffsCents: number
  /** What envelopes paid of it: added to the target (#430). */
  envelopePaidCents: number
  remainingCents: number
  note?: string | null
  prepaid: readonly { amountCents: number; termMonths: number }[]
  envelopes: readonly { name: string; paidCents: number }[]
}

interface FixedCharges {
  fixedCents: number
  toComeCents: number
  charges: readonly unknown[]
}

/**
 * A budget is fixed when its subscriptions and fixed charges make at least
 * half of its target (rent, energy, phone, subscriptions): the month holds
 * no surprise there, so it leaves the top of the page (the owner's « A ·
 * Fixes à part », 2026-12-15).
 */
export function isFixedLine(
  item: Pick<BudgetLine, 'targetCents'>,
  fixed: Pick<FixedCharges, 'fixedCents' | 'charges'> | undefined,
): boolean {
  return (
    fixed !== undefined &&
    item.targetCents > 0 &&
    fixed.charges.length > 0 &&
    fixed.fixedCents * 2 >= item.targetCents
  )
}

/** Whole euros keep the name readable; under 1 € stays exact. */
export function shortAmount(cents: number): string {
  return Math.abs(cents) < 100
    ? formatBudgetAmount(Math.abs(cents))
    : formatWholeEuros(Math.abs(cents))
}

/**
 * The short line under a budget's bar: what envelopes paid, prepaid
 * payments (#314, named apart: why the month is over), one-offs, its note.
 */
export function lineNotes(item: BudgetLine): string[] {
  const prepaid = item.prepaid.map(
    (p) =>
      `dont ${formatCents(p.amountCents)} payés ${everyWords(p.termMonths)}`,
  )
  const oneOffs =
    item.spentCents -
    item.spentExcludingOneOffsCents -
    item.prepaid.reduce((sum, p) => sum + p.amountCents, 0)
  return [
    ...item.envelopes.map(
      (paid) => `+ ${formatWholeEuros(paid.paidCents)} par ${paid.name}`,
    ),
    ...prepaid,
    oneOffs !== 0 && `dont exceptionnel ${formatCents(oneOffs)}`,
    item.note,
  ].filter((note): note is string => Boolean(note))
}

/**
 * A budget's bar: what the month's budget paid itself (what envelopes paid
 * adds to the target, #430, ADR 0008 §5), full once over.
 */
export function linePaid(item: BudgetLine, fixed?: FixedCharges) {
  const spentCents = item.spentCents - item.envelopePaidCents
  const over = item.remainingCents < 0
  const toComeCents = fixed && fixed.toComeCents > 0 ? fixed.toComeCents : 0
  return {
    spentCents,
    over,
    toComeCents,
    share:
      over || item.targetCents <= 0
        ? 1
        : Math.max(spentCents, 0) / item.targetCents,
    /** « 28 € sur 50 €, dont 8 € à venir », for readers. */
    text: `${formatBudgetAmount(spentCents)} sur ${formatBudgetAmount(item.targetCents)}${toComeCents > 0 ? `, dont ${formatBudgetAmount(toComeCents)} à venir` : ''}`,
  }
}

interface Charge {
  name: string
  amountCents: number
  on: string
  charged: boolean
}

/** « 1er », « 20 »: the day of a charge in its month. */
export function chargeDay(charge: Pick<Charge, 'on'>): string {
  const day = Number(charge.on.slice(8, 10))
  return day === 1 ? '1er' : String(day)
}

/** What a reader says for one charge: « Musicly, 8 €, prévu le 20 ». */
export function chargeLabel(charge: Charge): string {
  return `${charge.name}, ${formatWholeEuros(charge.amountCents)}, ${charge.charged ? 'payé' : 'prévu'} le ${chargeDay(charge)}`
}

/* ---------------------------------------------------------------------------
 * Reste à dépenser
 * ------------------------------------------------------------------------- */

interface Totals {
  targetCents: number
  spentCents: number
  remainingCents: number
}

interface BudgetMonth {
  items: readonly Pick<
    BudgetLine,
    | 'categoryId'
    | 'targetCents'
    | 'spentCents'
    | 'envelopePaidCents'
    | 'remainingCents'
  >[]
  totals: Totals & { envelopePaidCents: number }
}

export interface SharedMonth {
  lines: readonly { categoryIds: readonly string[] }[]
  totals: Totals
}

/** The user's categories that fill a shared line: counted there (#562). */
export function sharedCategoryIds(
  shared: readonly Pick<SharedMonth, 'lines'>[],
): Set<string> {
  return new Set(shared.flatMap((s) => s.lines.flatMap((l) => l.categoryIds)))
}

/**
 * What the big figure counts: the budget's own share against its targets
 * (what envelopes paid is theirs, #430), the shared budgets' lines with it
 * (#562, « A · Section »), a category that fills a shared line counted
 * there and never twice (« A · Par catégorie »).
 */
export function budgetTotals(
  data: BudgetMonth,
  shared: readonly SharedMonth[] = [],
): Totals {
  const mapped = sharedCategoryIds(shared)
  const moved = data.items.filter((item) => mapped.has(item.categoryId))
  const less = (pick: (item: BudgetMonth['items'][number]) => number) =>
    moved.reduce((total, item) => total + pick(item), 0)
  const own = {
    targetCents: data.totals.targetCents - less((i) => i.targetCents),
    spentCents: data.totals.spentCents - less((i) => i.spentCents),
    envelopePaidCents:
      data.totals.envelopePaidCents - less((i) => i.envelopePaidCents),
    remainingCents: data.totals.remainingCents - less((i) => i.remainingCents),
  }
  const sum = (pick: (s: SharedMonth) => number) =>
    shared.reduce((total, s) => total + pick(s), 0)
  return {
    remainingCents: own.remainingCents + sum((s) => s.totals.remainingCents),
    spentCents:
      own.spentCents - own.envelopePaidCents + sum((s) => s.totals.spentCents),
    targetCents: own.targetCents + sum((s) => s.totals.targetCents),
  }
}

/* ---------------------------------------------------------------------------
 * Revenus prévus
 * ------------------------------------------------------------------------- */

export interface IncomeLine {
  plannedCents: number
  receivedCents?: number | null
  expectedByNowCents?: number | null
  expectedOn?: string | null
  status: 'pending' | 'received' | 'short' | 'missing' | 'so_far'
}

const shortDay = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** `2026-11-27` → « 27 nov. », read in UTC so no time zone shifts it. */
function formatShortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return shortDay.format(new Date(Date.UTC(year, month - 1, day)))
}

export type IncomeTone = 'good' | 'warning' | 'muted'

/**
 * Where a planned income stands, in a few words, and whether it calls for
 * attention: what came in against the plan for a month that is over, against
 * what was due by the data's last day for a partial one, nothing for an
 * empty one.
 */
export function incomeLineState(line: IncomeLine): {
  text: string
  tone: IncomeTone
} {
  const received = line.receivedCents ?? 0
  switch (line.status) {
    case 'received':
      return { text: 'Reçu', tone: 'good' }
    case 'short':
      return {
        text: `Manque ${formatCents(
          (line.expectedByNowCents ?? line.plannedCents) - received,
        )}`,
        tone: 'warning',
      }
    case 'missing':
      return { text: 'Pas reçu', tone: 'warning' }
    case 'so_far':
      return { text: `${formatCents(received)} reçus`, tone: 'muted' }
    case 'pending':
      if (line.expectedOn) {
        return {
          text: `Attendu le ${formatShortDay(line.expectedOn)}`,
          tone: 'muted',
        }
      }
      return {
        text:
          line.receivedCents === null || line.receivedCents === undefined
            ? 'Rien d’importé'
            : `${formatCents(received)} reçus`,
        tone: 'muted',
      }
  }
}

/** « le 27 », beside the clock of an income still to come. */
export function incomeDay(line: IncomeLine): string | null {
  return line.status === 'pending' && line.expectedOn
    ? `le ${Number(line.expectedOn.slice(8, 10))}`
    : null
}

/** Share of the plan that came in, for the fill: 0 to 1. */
export function receivedShare(
  line: Pick<IncomeLine, 'plannedCents' | 'receivedCents'>,
): number {
  return line.plannedCents > 0
    ? Math.min((line.receivedCents ?? 0) / line.plannedCents, 1)
    : 0
}

/* ---------------------------------------------------------------------------
 * A budget's last months
 * ------------------------------------------------------------------------- */

export interface HistoryCell {
  month: string
  spentCents: number
  targetCents: number | null
  status?: string | null
}

/** The months before the current one that a budget's panel shows. */
const MONTHS_BEFORE = 4

/** « juillet 2026 : 420 € sur 450 €, dépassé », for readers. */
export function describeMonth(cell: HistoryCell): string {
  const target =
    cell.targetCents === null
      ? ', sans budget'
      : ` sur ${formatCents(cell.targetCents)}`
  const over = cell.status === 'over' ? ', dépassé' : ''
  return `${formatMonth(cell.month).toLowerCase()} : ${formatCents(cell.spentCents)}${target}${over}`
}

/** How far the target was used, 0 to 1, for a bar. */
export function usedShare(cell: HistoryCell): number {
  if (cell.targetCents === null || cell.targetCents <= 0) return 0
  return Math.min(Math.max(cell.spentCents, 0) / cell.targetCents, 1)
}

/**
 * The month shown, then the budgeted months before it, newest first (the
 * owner's « E · Grand chiffre, mois en pastilles », 2026-12-15).
 */
export function lineMonths<T extends HistoryCell>(
  months: readonly T[],
): { now: T; before: T[] } | null {
  const now = months.at(-1)
  if (!now) return null
  return {
    now,
    before: months
      .slice(0, -1)
      .filter((cell) => cell.targetCents !== null)
      .slice(-MONTHS_BEFORE)
      .reverse(),
  }
}
