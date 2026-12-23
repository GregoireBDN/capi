/**
 * What the dashboard says at a glance (#405, the owner's direction « A. À
 * faire, puis un chiffre »): how old the bank data is and how the month's
 * spending stands against an even pace. Pure functions, so the rules are
 * tested apart from the page. The things to do come from the API (#532).
 */

/**
 * Bank data older than this many days is stale: the dashboard says how old
 * its figures are (the same as `BANK_STALE_AFTER_DAYS` in the API, behind
 * « À faire »'s import).
 */
export const STALE_AFTER_DAYS = 7

/** Whole days from `from` to `to`, two calendar dates (`YYYY-MM-DD`). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000,
  )
}

/** True when the bank data stops more than `STALE_AFTER_DAYS` before today. */
export function isStale(dataUntil: string | null, today: string): boolean {
  return dataUntil !== null && daysBetween(dataUntil, today) > STALE_AFTER_DAYS
}

/**
 * One thing « À faire » lists, as `GET /dashboard/todos` returns it (#532:
 * the rule lives in the API, `dashboard/todos/todos.ts`, shared with the
 * MCP). The generated `TodoDto` has every field optional; this union says
 * which ones each kind carries.
 */
export type Todo =
  | { kind: 'import'; dataUntil: string | null; ageDays: number | null }
  | {
      kind: 'bank_consent'
      id: string
      name: string
      endsOn: string
      ended: boolean
    }
  | { kind: 'close'; month: string; missing: number }
  | { kind: 'budget'; month: string }
  | { kind: 'review'; count: number }
  | { kind: 'capture'; count: number }
  | {
      kind: 'repayment'
      count: number
      contactName: string
      amountCents: number
    }
  | { kind: 'renewal'; id: string; name: string; renewalDate: string }
  | { kind: 'subscriptions'; count: number }
  | { kind: 'values'; count: number }
  | { kind: 'balances'; count: number }

export interface PaceInput {
  targetCents: number
  /** Spent in the budgeted categories. */
  spentCents: number
  /** The day the month's data is read to (its last known day). */
  day: number
  daysInMonth: number
}

export interface Pace {
  /** Target − spent; negative when over. */
  leftCents: number
  /** What an even pace through the month would have spent by `day`. */
  paceCents: number
  /** Spent − pace: positive when ahead of the pace (spending fast). */
  aheadCents: number
  over: boolean
  /**
   * `under` (behind the pace by at least 10 €), `on` (within 10 €),
   * `ahead` (spending faster), `over` (past the target).
   */
  state: 'under' | 'on' | 'ahead' | 'over'
}

/** Within this many cents of the pace, the month is « dans le rythme ». */
const ON_PACE_CENTS = 1_000

/**
 * The month's spending against an even pace, read up to the day its data
 * goes to (like for like with a partial month: the pace of the days known,
 * not of today).
 */
export function budgetPace(input: PaceInput): Pace {
  const leftCents = input.targetCents - input.spentCents
  const day = Math.max(0, Math.min(input.day, input.daysInMonth))
  const paceCents =
    input.daysInMonth > 0
      ? Math.round((input.targetCents * day) / input.daysInMonth)
      : 0
  const aheadCents = input.spentCents - paceCents
  const over = leftCents < 0
  const state = over
    ? 'over'
    : Math.abs(aheadCents) < ON_PACE_CENTS
      ? 'on'
      : aheadCents < 0
        ? 'under'
        : 'ahead'
  return { leftCents, paceCents, aheadCents, over, state }
}

/** Number of days in `month` (`YYYY-MM`). */
export function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
}
