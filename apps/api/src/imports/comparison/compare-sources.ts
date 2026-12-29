import { addDays } from '#/common/calendar'
import { endOfDayBalance } from '#/common/end-of-day-balance'
import { normalizeLabel } from '#/common/labels/label'
import type { ExistingTransaction } from '#/imports/dedupe/dedupe'
import type { ImportPeriod } from '#/imports/preview/build-preview'
import type {
  ImportPreviewData,
  PreviewRow,
} from '#/imports/preview/preview.types'
import type {
  ComparedMonth,
  OnlyInCapi,
  SourceComparison,
} from './comparison.types'

/** An operation the account will hold once the import is confirmed. */
interface Held {
  day: string
  amountCents: number
}

/** A day whose balance at its end is known, from a file. */
interface KnownBalance {
  day: string
  cents: number
}

const monthOf = (day: string) => day.slice(0, 7)

/**
 * What an account holds beside what its new source gives (#1526), over the
 * months both cover. Pure, and no matching of its own: the pairs are the
 * preview's (its exact and probable duplicates, the entries its rows
 * replace). Null when they have no month in common.
 */
export function compareSources({
  preview,
  existing,
  period,
}: {
  preview: ImportPreviewData
  existing: readonly ExistingTransaction[]
  period: ImportPeriod
}): SourceComparison | null {
  const onlyInCapi = leftInCapi(preview, existing, period)
  const months = new Map<string, ComparedMonth>()
  const at = (day: string): ComparedMonth => {
    const month = monthOf(day)
    const found = months.get(month) ?? emptyMonth(month)
    months.set(month, found)
    return found
  }
  for (const row of preview.rows) if (isPaired(row)) at(row.bookingDate).both++
  for (const { bookingDate } of onlyInCapi) at(bookingDate).onlyInCapi++
  if (months.size === 0) return null
  // A month Capi knows nothing of is not compared: its rows are just new.
  for (const row of preview.rows) {
    const month = months.get(monthOf(row.bookingDate))
    if (month && !isPaired(row)) month.onlyInSource++
  }

  const known = knownBalances(preview.rows, existing, period)
  const held = heldAfter(preview.rows, onlyInCapi)
  return {
    months: [...months.values()]
      .sort((a, b) => b.month.localeCompare(a.month))
      .map((month) => ({
        ...month,
        balanceGapCents: balanceGap(month.month, known, held),
      })),
    onlyInCapi,
  }
}

/** Something to look at even when every row is stored already. */
export function hasDifferences({ months, onlyInCapi }: SourceComparison) {
  return onlyInCapi.length > 0 || months.some((m) => !!m.balanceGapCents)
}

const emptyMonth = (month: string): ComparedMonth => ({
  month,
  both: 0,
  onlyInSource: 0,
  onlyInCapi: 0,
  balanceGapCents: null,
})

const isPaired = (row: PreviewRow) => row.status !== 'new' || !!row.manualMatch

/**
 * What the period holds in Capi and the source does not: rows of another
 * import, and entries typed or captured (those the preview lists too: an
 * expected charge is not an operation, a recent entry may still come).
 */
function leftInCapi(
  preview: ImportPreviewData,
  existing: readonly ExistingTransaction[],
  { periodStart, periodEnd }: ImportPeriod,
): OnlyInCapi[] {
  if (!periodStart || !periodEnd) return []
  const paired = new Set(preview.rows.map((row) => row.existing?.id))
  const rows = existing
    .filter(
      ({ id, bookingDate }) =>
        !paired.has(id) &&
        bookingDate >= periodStart &&
        bookingDate <= periodEnd,
    )
    .map((tx) => ({
      id: tx.id,
      bookingDate: tx.bookingDate,
      amountCents: tx.amountCents,
      label:
        normalizeLabel(tx.rawLabel, tx.amountCents).merchant ?? tx.rawLabel,
      origin: 'imported' as const,
      foreign: null,
    }))
  const typed = (preview.unmatchedManual ?? []).map((entry) => ({
    id: entry.id,
    bookingDate: entry.bookingDate,
    amountCents: entry.amountCents,
    label: entry.rawLabel,
    origin: entry.captured ? ('captured' as const) : ('typed' as const),
    foreign: entry.foreign ?? null,
  }))
  return [...rows, ...typed].sort((a, b) =>
    b.bookingDate.localeCompare(a.bookingDate),
  )
}

/** The account's operations once confirmed, duplicates left out as proposed. */
function heldAfter(
  rows: readonly PreviewRow[],
  onlyInCapi: readonly OnlyInCapi[],
): Held[] {
  return [
    ...rows.map((row) => ({
      day: row.existing?.bookingDate ?? row.bookingDate,
      amountCents: row.amountCents,
    })),
    ...onlyInCapi.map((left) => ({
      day: left.bookingDate,
      amountCents: left.amountCents,
    })),
  ]
}

/**
 * The balances known over the period, oldest first: the new file's, else
 * those of the files imported before (a bank read gives none). Starts with
 * the balance before the first of them.
 */
function knownBalances(
  rows: readonly PreviewRow[],
  existing: readonly ExistingTransaction[],
  { periodStart, periodEnd }: ImportPeriod,
): KnownBalance[] {
  if (!periodStart || !periodEnd) return []
  const given = rows.some((row) => row.balanceAfterCents !== null)
  const byDay = new Map<
    string,
    { amountCents: number; balanceAfterCents: number }[]
  >()
  for (const { bookingDate, amountCents, balanceAfterCents } of given
    ? rows
    : existing) {
    if (bookingDate < periodStart || bookingDate > periodEnd) continue
    if (balanceAfterCents == null) continue
    const day = byDay.get(bookingDate) ?? []
    byDay.set(bookingDate, [...day, { amountCents, balanceAfterCents }])
  }
  const known: KnownBalance[] = []
  for (const day of [...byDay.keys()].sort()) {
    const ofDay = byDay.get(day)!
    const cents = endOfDayBalance(ofDay)
    if (cents === null) continue
    if (known.length === 0) {
      const moved = ofDay.reduce((sum, row) => sum + row.amountCents, 0)
      known.push({ day: addDays(day, -1), cents: cents - moved })
    }
    known.push({ day, cents })
  }
  return known
}

/**
 * How far the account would be from its known balance at the end of the
 * month: what the balance moved by, less what the operations add up to. From
 * the last balance known before the month; null without one to compare.
 */
function balanceGap(
  month: string,
  known: readonly KnownBalance[],
  held: readonly Held[],
): number | null {
  const end = known.filter(({ day }) => monthOf(day) === month).at(-1)
  const start =
    known.filter(({ day }) => monthOf(day) < month).at(-1) ??
    known.find(({ day }) => monthOf(day) === month)
  if (!start || !end || start.day === end.day) return null
  const moved = held
    .filter(({ day }) => day > start.day && day <= end.day)
    .reduce((sum, { amountCents }) => sum + amountCents, 0)
  return end.cents - start.cents - moved
}
