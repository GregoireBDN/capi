import { absoluteDaysBetween, maxDate, minDate } from '#/common/calendar'
import { normalizeLabel } from '#/common/labels/label'
import {
  checkContinuity,
  classifyRows,
  computeDedupeHashes,
  type ParsedRow,
} from '#/imports'
import type { DayRange } from '../bank-connector'

/** The same operation may be booked a few days apart by two sources. */
const NEAR_DAYS = 5

/** Counts only: nothing here says what was bought, or for how much. */
export interface Comparison {
  /** The days both sources cover; null when they share none. */
  days: DayRange | null
  connection: number
  export: number
  /** Would be recognised as already imported. */
  exact: number
  /** Would be shown as probable duplicates, for the user to decide. */
  probable: number
  /** Would come in as new although the export has the same amount… */
  sameDayOtherLabel: number
  nearDay: number
  /** … and those with no such operation in the export. */
  onlyConnection: number
  /** In the export, and in nothing the connection gave. */
  onlyExport: number
  withBalance: number
  /** Whether those balances follow each other; null when not checkable. */
  balancesFollow: boolean | null
}

/**
 * How a connection's rows would meet the ones a CIC export already brought:
 * the import's own dedupe, run with the export as what is stored.
 */
export function compareWithExport(
  connectionRows: ParsedRow[],
  exportRows: ParsedRow[],
): Comparison {
  const days = commonDays(connectionRows, exportRows)
  const inDays = (row: ParsedRow) =>
    days !== null && row.bookingDate >= days.from && row.bookingDate <= days.to
  const rows = connectionRows.filter(inDays)
  const stored = exportRows.filter(inDays)

  const statuses = classify(rows, stored)
  const matched = new Set(
    statuses.flatMap((s) => (s.status === 'new' ? [] : [s.existingId])),
  )
  const count = (status: string) =>
    statuses.filter((s) => s.status === status).length

  const left = stored.filter((_, index) => !matched.has(String(index)))
  const unknown = rows.filter((_, index) => statuses[index].status === 'new')
  const sameDay = takeSameAmount(unknown, left, 0)
  const near = takeSameAmount(sameDay.rows, sameDay.stored, NEAR_DAYS)

  const continuity = checkContinuity(rows, null)
  return {
    days,
    connection: rows.length,
    export: stored.length,
    exact: count('duplicate'),
    probable: count('conflict'),
    sameDayOtherLabel: sameDay.taken,
    nearDay: near.taken,
    onlyConnection: near.rows.length,
    onlyExport: near.stored.length,
    withBalance: rows.filter((row) => row.balanceAfterCents !== null).length,
    balancesFollow: continuity.checked ? continuity.ok : null,
  }
}

function classify(rows: ParsedRow[], stored: ParsedRow[]) {
  const withMerchant = (row: ParsedRow) => ({
    ...row,
    merchantKey: normalizeLabel(row.rawLabel, row.amountCents).merchantKey,
  })
  const storedHashes = computeDedupeHashes(stored)
  return classifyRows(
    rows.map(withMerchant),
    computeDedupeHashes(rows),
    stored.map((row, index) => ({
      ...withMerchant(row),
      id: String(index),
      dedupeHash: storedHashes[index],
    })),
  )
}

/** Pairs rows of the same amount, one to one, at most `maxDays` apart. */
function takeSameAmount(
  rows: ParsedRow[],
  stored: ParsedRow[],
  maxDays: number,
) {
  const left = [...stored]
  const unpaired = rows.filter((row) => {
    const at = left.findIndex(
      (other) =>
        other.amountCents === row.amountCents &&
        absoluteDaysBetween(other.bookingDate, row.bookingDate) <= maxDays,
    )
    if (at === -1) return true
    left.splice(at, 1)
    return false
  })
  return {
    rows: unpaired,
    stored: left,
    taken: rows.length - unpaired.length,
  }
}

function commonDays(a: ParsedRow[], b: ParsedRow[]): DayRange | null {
  const first = daysOf(a)
  const second = daysOf(b)
  if (!first || !second) return null
  const from = maxDate(first.from, second.from)
  const to = minDate(first.to, second.to)
  return from <= to ? { from, to } : null
}

/** First and last booking days of the rows; null without rows. */
export function daysOf(rows: ParsedRow[]): DayRange | null {
  if (rows.length === 0) return null
  const days = rows.map((row) => row.bookingDate)
  return { from: days.reduce(minDate), to: days.reduce(maxDate) }
}
