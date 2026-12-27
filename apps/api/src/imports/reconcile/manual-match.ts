import {
  significantTokens,
  tokenOverlap,
} from '#/imports/dedupe/label-similarity'
import { addDays, toEpochDay } from '#/common/calendar'
import { MANUAL_MATCH_TOLERANCE_DAYS } from '#/common/match-tolerance'

/**
 * Reconciliation of expenses noted by hand during the month (#137) with the
 * bank rows of an import. Pure functions only: no I/O, no logging (labels
 * and amounts are private data).
 *
 * A manual expense matches an incoming row of the same account with the same
 * amount whose booking date is at most `MANUAL_MATCH_TOLERANCE_DAYS` away
 * (a card payment is booked by the bank a few days after the purchase, a
 * weekend or a bank holiday adds more). Labels are optional on manual
 * expenses, so they only rank candidates, never rule one out.
 *
 * Matching is one-to-one: a manual expense is replaced by at most one bank
 * row and a bank row replaces at most one manual expense. Candidate pairs are
 * assigned greedily, best first: closest dates, then a bank row booked on or
 * after the manual date (the usual delay) rather than before, then label
 * similarity, then file order, then the manual expense booked first (id as
 * last tie-break). So two identical expenses noted the same day pair with two
 * identical bank rows, and a third identical row stays unmatched.
 *
 * A payment captured on the phone (#1017, #1019) may also match a row of
 * another amount when the merchant agrees (`sameMerchant`): a close amount
 * (a tip, a fuel pump's final amount: within `CLOSE_AMOUNT_MIN_CENTS` or
 * `CLOSE_AMOUNT_SHARE`), or any amount of its sign for a capture in another
 * currency (it holds 0 €; the bank's euros win, no exchange rate is looked
 * up). Typed manual entries keep the exact rule.
 */

/** A close amount may differ by this much in any case: 3 €. */
export const CLOSE_AMOUNT_MIN_CENTS = 300
/** …or by this share of the captured amount: 20 % (a tip). */
export const CLOSE_AMOUNT_SHARE = 0.2

/** Why a row replaces a manual transaction, shown in the preview. */
export type MatchReason = 'exact' | 'close' | 'foreign' | 'expected'

export interface ManualMatch {
  id: string
  reason: MatchReason
}

export interface ManualExpense {
  id: string
  bookingDate: string
  /** Signed integer cents (negative for an expense). */
  amountCents: number
  rawLabel: string
  /**
   * An expected charge (#661): the occurrence it stands for and its
   * subscription's merchant key. It matches by merchant, not by amount.
   */
  expected?: ExpectedLink | null
  /** A payment captured on the phone (#1017): it may match by merchant. */
  capture?: CaptureLink | null
}

export interface CaptureLink {
  /** `normalizeLabel` key of the merchant captured. */
  merchantKey: string | null
  /** Captured in another currency (the row holds 0 €): its sign. */
  foreignSign?: -1 | 1 | null
}

interface ExpectedLink {
  recurringItemId: string
  /** The occurrence's day (`expected_on`). */
  on: string
  /** The subscription's merchant key (`recurring_items.merchant_key`). */
  merchantKey: string
  /** The subscription's name, for the preview. */
  name: string
  /**
   * Added by hand, no bank row seen yet (#914): its merchant key comes from
   * its name, so a row of the same amount matches it too.
   */
  byAmount?: boolean
}

export interface MatchableRow {
  bookingDate: string
  amountCents: number
  rawLabel: string
  /** The row's merchant key (`normalizeLabel`), for expected charges. */
  merchantKey?: string | null
}

interface Candidate {
  i: number
  j: number
  dayDiff: number
  /** The bank row is booked before the expense was noted. */
  early: boolean
  similarity: number
  /** Cents between the two amounts (0 for a foreign capture). */
  amountDiff: number
  reason: MatchReason
}

export interface MatchOptions {
  toleranceDays?: number
  /** Manual transactions the owner kept apart in the preview: never matched. */
  excluded?: ReadonlySet<string>
}

/**
 * The manual expense each row replaces (its id), or null; in row order. Rows
 * passed as null (exact duplicates, conflicts) are never matched.
 */
export function matchManualExpenses(
  rows: readonly (MatchableRow | null)[],
  manual: readonly ManualExpense[],
  toleranceDays: number = MANUAL_MATCH_TOLERANCE_DAYS,
): (string | null)[] {
  return reconcileManualExpenses(rows, manual, { toleranceDays }).map(
    (match) => match?.id ?? null,
  )
}

/**
 * The manual expense each row replaces and why, or null; in row order. Rows
 * passed as null (exact duplicates, conflicts, rows the owner kept apart) are
 * never matched.
 */
export function reconcileManualExpenses(
  rows: readonly (MatchableRow | null)[],
  allManual: readonly ManualExpense[],
  {
    toleranceDays = MANUAL_MATCH_TOLERANCE_DAYS,
    excluded = new Set(),
  }: MatchOptions = {},
): (ManualMatch | null)[] {
  if (!Number.isInteger(toleranceDays) || toleranceDays < 0) {
    throw new RangeError('toleranceDays must be a non-negative integer')
  }
  const manual = allManual.filter((m) => !excluded.has(m.id))
  const result: (ManualMatch | null)[] = rows.map(() => null)
  const used = new Set<number>()
  // Expected charges first (#661), by their subscription's merchant.
  matchExpected(rows, manual, toleranceDays, result, used)

  const manualTokens = manual.map((m) => significantTokens(m.rawLabel))
  const manualDays = manual.map((m) => toEpochDay(m.bookingDate))

  const candidates: Candidate[] = []
  rows.forEach((row, i) => {
    if (!row || result[i] !== null) return
    const rowDay = toEpochDay(row.bookingDate)
    const rowTokens = significantTokens(row.rawLabel)
    manual.forEach((m, j) => {
      if (m.expected || used.has(j)) return
      const fit = amountFit(row, m)
      if (fit === null) return
      const delta = rowDay - manualDays[j]
      const dayDiff = Math.abs(delta)
      if (dayDiff > toleranceDays) return
      candidates.push({
        i,
        j,
        dayDiff,
        early: delta < 0,
        similarity: tokenOverlap(rowTokens, manualTokens[j]),
        ...fit,
      })
    })
  })

  candidates.sort(
    (a, b) =>
      a.dayDiff - b.dayDiff ||
      a.amountDiff - b.amountDiff ||
      Number(a.early) - Number(b.early) ||
      b.similarity - a.similarity ||
      a.i - b.i ||
      compareManual(manual[a.j], manual[b.j]),
  )

  for (const c of candidates) {
    if (result[c.i] !== null || used.has(c.j)) continue
    used.add(c.j)
    result[c.i] = { id: manual[c.j].id, reason: c.reason }
  }
  return result
}

/**
 * Whether `row` may replace `m` on its amount, and how far apart they are:
 * the same amount, or for a captured payment of the same merchant a close
 * amount of the same sign, or any amount of its sign when it was captured in
 * another currency. Null when it may not.
 */
export function amountFit(
  row: MatchableRow,
  m: ManualExpense,
): Pick<Candidate, 'amountDiff' | 'reason'> | null {
  const capture = m.capture
  if (m.amountCents === row.amountCents && !capture?.foreignSign) {
    return { amountDiff: 0, reason: 'exact' }
  }
  if (!capture) return null
  const rowKey = row.merchantKey ?? null
  if (!sameMerchant(capture.merchantKey, rowKey)) return null
  if (capture.foreignSign) {
    return Math.sign(row.amountCents) === capture.foreignSign
      ? { amountDiff: 0, reason: 'foreign' }
      : null
  }
  if (Math.sign(row.amountCents) !== Math.sign(m.amountCents)) return null
  const amountDiff = Math.abs(row.amountCents - m.amountCents)
  return amountDiff <= closeAmountTolerance(m.amountCents)
    ? { amountDiff, reason: 'close' }
    : null
}

/** How far a bank amount may be from a captured one: 3 € or 20 %. */
export function closeAmountTolerance(capturedCents: number): number {
  return Math.max(
    CLOSE_AMOUNT_MIN_CENTS,
    Math.floor(Math.abs(capturedCents) * CLOSE_AMOUNT_SHARE),
  )
}

/**
 * Two merchant keys name the same merchant: equal, or one is the other's
 * first words (`TOTAL` and `TOTAL ACCESS`). A missing key never matches.
 */
export function sameMerchant(a: string | null, b: string | null): boolean {
  if (!a || !b) return false
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `)
}

/**
 * Pairs the expected charges (#661) with rows of their subscription's
 * merchant key, of the same sign, whose day is at most `toleranceDays` from
 * the occurrence's, whatever the amount (a new price is still the charge),
 * or, for a subscription added by hand still awaiting its bank row (#914),
 * of the very same amount whatever the merchant:
 * closest day first, then the same amount, then a row booked on or after the
 * day, then file order. One to one; fills `result` and `used`.
 */
function matchExpected(
  rows: readonly (MatchableRow | null)[],
  manual: readonly ManualExpense[],
  toleranceDays: number,
  result: (ManualMatch | null)[],
  used: Set<number>,
): void {
  const candidates: (Omit<Candidate, 'amountDiff' | 'reason'> & {
    sameAmount: boolean
  })[] = []
  rows.forEach((row, i) => {
    if (!row) return
    const rowDay = toEpochDay(row.bookingDate)
    manual.forEach((m, j) => {
      const expected = m.expected
      if (!expected) return
      const sameKey = expected.merchantKey === row.merchantKey
      const sameAmount = m.amountCents === row.amountCents
      if (!sameKey && !(expected.byAmount && sameAmount)) return
      if (Math.sign(m.amountCents) !== Math.sign(row.amountCents)) return
      const delta = rowDay - toEpochDay(expected.on)
      const dayDiff = Math.abs(delta)
      if (dayDiff > toleranceDays) return
      candidates.push({
        i,
        j,
        dayDiff,
        early: delta < 0,
        similarity: 0,
        sameAmount,
      })
    })
  })
  candidates.sort(
    (a, b) =>
      a.dayDiff - b.dayDiff ||
      Number(b.sameAmount) - Number(a.sameAmount) ||
      Number(a.early) - Number(b.early) ||
      a.i - b.i ||
      compareManual(manual[a.j], manual[b.j]),
  )
  for (const c of candidates) {
    if (result[c.i] !== null || used.has(c.j)) continue
    used.add(c.j)
    result[c.i] = { id: manual[c.j].id, reason: 'expected' }
  }
}

/** Deterministic tie-break, independent of the order `manual` came in. */
function compareManual(a: ManualExpense, b: ManualExpense): number {
  if (a.bookingDate !== b.bookingDate) {
    return a.bookingDate < b.bookingDate ? -1 : 1
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * Manual expenses an import of `periodStart`–`periodEnd` should have
 * replaced but did not: booked in the period, early enough that their bank
 * row is due in the file (more than the tolerance before its end). They stay
 * and are flagged for review. Expected charges are asked about instead
 * (`missingExpected`).
 */
export function unmatchedInPeriod<
  T extends { id: string; bookingDate: string; expected?: unknown },
>(
  manual: readonly T[],
  matchedIds: ReadonlySet<string>,
  periodStart: string,
  periodEnd: string,
  toleranceDays: number = MANUAL_MATCH_TOLERANCE_DAYS,
): T[] {
  const last = addDays(periodEnd, -toleranceDays)
  return manual.filter(
    (m) =>
      !m.expected &&
      !matchedIds.has(m.id) &&
      m.bookingDate >= periodStart &&
      m.bookingDate <= last,
  )
}

/**
 * Expected charges (#661) an import of `periodStart`–`periodEnd` covers
 * without their bank row: the occurrence's day and the window after it are
 * in the file. The preview asks about each (cancelled? later? delete?).
 */
export function missingExpected<T extends ManualExpense>(
  manual: readonly T[],
  matchedIds: ReadonlySet<string>,
  periodStart: string,
  periodEnd: string,
  toleranceDays: number = MANUAL_MATCH_TOLERANCE_DAYS,
): T[] {
  const last = addDays(periodEnd, -toleranceDays)
  return manual.filter(
    (m) =>
      !!m.expected &&
      !matchedIds.has(m.id) &&
      m.expected.on >= periodStart &&
      m.expected.on <= last,
  )
}

/** Days around a file's period where its manual expenses are looked up. */
export function manualLookupRange(
  periodStart: string,
  periodEnd: string,
  toleranceDays: number = MANUAL_MATCH_TOLERANCE_DAYS,
): { from: string; to: string } {
  return {
    from: addDays(periodStart, -toleranceDays),
    to: addDays(periodEnd, toleranceDays),
  }
}
