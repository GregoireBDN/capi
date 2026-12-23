import { daysBetween } from '#/common/calendar'
import {
  normalizeLabelForHash,
  type ParsedRow,
  significantTokens,
  tokenOverlap,
} from '#/imports'
import type { BankOperation } from '../bank-connector'
import { toParsedRows } from '../to-parsed-rows'
import { type Comparison, compareWithExport } from './compare-with-export'

/** The dates a provider gives for one operation. */
export const PROVIDER_DATES = [
  'bookingDate',
  'valueDate',
  'transactionDate',
] as const
export type ProviderDate = (typeof PROVIDER_DATES)[number]

/** How one of the provider's dates does, taken as the row's day. */
export interface DateTrial {
  date: ProviderDate
  /** Operations that carry it; the others keep their booking date. */
  given: number
  comparison: Comparison
  /** Sure pairs where it is the export's « Date », and « Date de valeur ». */
  isExportDate: number
  isExportValueDate: number
}

export type LabelMatch = 'same' | 'spacing' | 'contained' | 'close' | 'other'

export interface SourceDifferences {
  /** Operations whose amount is met once in each source: no chance pairs. */
  surePairs: number
  dates: DateTrial[]
  /** Days from the export's date to the connection's booking date → pairs. */
  bookingGaps: Map<number, number>
  labels: Record<LabelMatch, number>
}

interface Pair {
  operation: BankOperation
  row: ParsedRow
}

/**
 * What makes the same operation look different in the two sources: which of
 * the provider's dates is the export's, and how far the labels are. Counts
 * only, like the comparison.
 */
export function compareSources(
  operations: BankOperation[],
  exportRows: ParsedRow[],
): SourceDifferences {
  const pairs = surePairs(operations, exportRows)
  const labels = { same: 0, spacing: 0, contained: 0, close: 0, other: 0 }
  const bookingGaps = new Map<number, number>()
  for (const { operation, row } of pairs) {
    labels[labelMatch(operation.label, row.rawLabel)] += 1
    const gap = daysBetween(row.bookingDate, operation.bookingDate)
    bookingGaps.set(gap, (bookingGaps.get(gap) ?? 0) + 1)
  }
  return {
    surePairs: pairs.length,
    dates: PROVIDER_DATES.map((date) =>
      tryDate(date, { operations, exportRows, pairs }),
    ),
    bookingGaps,
    labels,
  }
}

function tryDate(
  date: ProviderDate,
  sources: {
    operations: BankOperation[]
    exportRows: ParsedRow[]
    pairs: Pair[]
  },
): DateTrial {
  const dated = sources.operations.map((operation) => ({
    ...operation,
    bookingDate: operation[date] ?? operation.bookingDate,
  }))
  const count = (matches: (pair: Pair) => boolean) =>
    sources.pairs.filter(matches).length
  return {
    date,
    given: sources.operations.filter((operation) => operation[date]).length,
    comparison: compareWithExport(toParsedRows(dated), sources.exportRows),
    isExportDate: count((p) => p.operation[date] === p.row.bookingDate),
    isExportValueDate: count(
      (p) => p.row.valueDate !== null && p.operation[date] === p.row.valueDate,
    ),
  }
}

/** Pairs by an amount each source has exactly once. */
function surePairs(
  operations: BankOperation[],
  exportRows: ParsedRow[],
): Pair[] {
  const rows = onceByAmount(exportRows)
  return [...onceByAmount(operations)].flatMap(([amount, operation]) => {
    const row = rows.get(amount)
    return row ? [{ operation, row }] : []
  })
}

function onceByAmount<T extends { amountCents: number }>(
  items: T[],
): Map<number, T> {
  const once = new Map<number, T>()
  const seen = new Set<number>()
  for (const item of items) {
    if (seen.has(item.amountCents)) once.delete(item.amountCents)
    else once.set(item.amountCents, item)
    seen.add(item.amountCents)
  }
  return once
}

function labelMatch(connection: string, exported: string): LabelMatch {
  const a = normalizeLabelForHash(connection)
  const b = normalizeLabelForHash(exported)
  if (a === b) return 'same'
  const tightA = a.replaceAll(' ', '')
  const tightB = b.replaceAll(' ', '')
  if (tightA === tightB) return 'spacing'
  if (tightA.includes(tightB) || tightB.includes(tightA)) return 'contained'
  return tokenOverlap(
    significantTokens(connection),
    significantTokens(exported),
  ) > 0
    ? 'close'
    : 'other'
}

const DATE_NAMES: Record<ProviderDate, string> = {
  bookingDate: 'booking date',
  valueDate: 'value date',
  transactionDate: 'operation date',
}

/** Counts and gaps in days only: no label, amount or date of an operation. */
export function formatDifferences(differences: SourceDifferences): string {
  const { surePairs: sure, labels } = differences
  const gaps = [...differences.bookingGaps]
    .sort(([a], [b]) => a - b)
    .map(([gap, count]) => `${gap}d: ${count}`)
  return [
    `Sure pairs (one amount)  ${sure}`,
    `  days export → booking  ${gaps.join(', ') || 'none'}`,
    `  label                  same ${labels.same}, spaces only ${labels.spacing}, one inside the other ${labels.contained}, close ${labels.close}, other ${labels.other}`,
    ...differences.dates.flatMap((trial) => {
      const { exact, probable, sameDayOtherLabel, nearDay } = trial.comparison
      return [
        `With the ${DATE_NAMES[trial.date]} (given on ${trial.given})`,
        `  is the export's        date ${trial.isExportDate}, value date ${trial.isExportValueDate}`,
        `  would give             exact ${exact}, probable ${probable}, twice ${sameDayOtherLabel + nearDay}`,
      ]
    }),
  ].join('\n')
}
