import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { type CsvRecord, headerKey, readCsv } from '#/common/files/read-csv'
import type { ParseIssue } from '#/common/files/parse-issue'
import { HOUR_MS, MINUTE_MS } from '#/common/durations'

/** Longest ticker kept (`crypto_movements.asset`). */
const MAX_TICKER_LENGTH = 20
const MAX_OPERATION_LENGTH = 100
const MAX_WALLET_LENGTH = 50
const MAX_REF_LENGTH = 100
/** Lines searched for the header row (Coinbase puts a preamble first). */
export const HEADER_SEARCH_LINES = 15

/** Collapsed, trimmed operation type (`Transaction  Buy ` → `Transaction Buy`). */
function cleanText(text: string, max: number): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max)
}

/**
 * A run of 20 letters or digits: the shape of a key, an address or a
 * transaction hash (an xpub is 111 characters, an address 26 or more, a hash
 * 64), never of an operation type or a wallet name. A damaged line can be
 * read shifted even with the header's field count (a field lost here, one
 * gained there): such a cell is never kept as a name (#860).
 */
const KEY_SHAPED = /[A-Za-z0-9]{20}/

export function looksLikeKey(text: string): boolean {
  return KEY_SHAPED.test(text)
}

export const cleanOperation = (text: string) =>
  cleanText(text, MAX_OPERATION_LENGTH)
export const cleanWallet = (text: string) => cleanText(text, MAX_WALLET_LENGTH)
export const cleanRef = (text: string) => cleanText(text, MAX_REF_LENGTH)

export interface HeaderMatch {
  /** Index of the header record. */
  index: number
  /** Column position by key. */
  columns: Map<string, number>
  /** Fields of the header row, trailing empty ones left out. */
  width: number
}

/**
 * Finds the header row among the first records: the first one holding every
 * `required` column (any of its aliases). Records before it are skipped and
 * never read further (Coinbase's preamble names the account holder).
 */
export function findHeader(
  records: CsvRecord[],
  aliases: Record<string, readonly string[]>,
  required: readonly string[],
): HeaderMatch | null {
  const limit = Math.min(records.length, HEADER_SEARCH_LINES)
  for (let index = 0; index < limit; index++) {
    const keys = records[index].fields.map(headerKey)
    const columns = new Map<string, number>()
    for (const [name, names] of Object.entries(aliases)) {
      const position = keys.findIndex((key) => names.includes(key))
      if (position >= 0) columns.set(name, position)
    }
    if (required.every((name) => columns.has(name))) {
      return { index, columns, width: filledWidth(records[index].fields) }
    }
  }
  return null
}

/** Number of fields up to the last non-empty one. */
function filledWidth(fields: string[]): number {
  let width = fields.length
  while (width > 0 && fields[width - 1].trim() === '') width--
  return width
}

/**
 * Why a data row cannot be read against its header, or null when it can
 * (#860). A row must have the header's field count: one field short or long
 * would be read shifted, and could keep a column that is never read (an
 * xpub, a raw transaction hash, an address) as a name. Trailing empty
 * fields past the header's are tolerated.
 */
export function widthIssue(
  fields: string[],
  header: HeaderMatch,
): string | null {
  if (fields.length < header.width) return 'Ligne incomplète'
  if (filledWidth(fields) > header.width) return 'Colonnes en trop'
  return null
}

export function readRecords(text: string): {
  records: CsvRecord[]
  issues: ParseIssue[]
} {
  const { records, unterminatedLines } = readCsv(text)
  return {
    records,
    issues: unterminatedLines.map((lineNumber) => ({
      lineNumber,
      message: 'Guillemet non fermé',
    })),
  }
}

const TIMESTAMP =
  /^(\d{2}|\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?: ?UTC| ?Z|([+-]\d{2}):?(\d{2}))?$/i

/** Milliseconds of a written UTC offset (`+01:00`), 0 without one. */
function offsetMs(hours: string | undefined, minutes: string): number {
  if (hours === undefined) return 0
  const sign = hours.startsWith('-') ? -1 : 1
  return (
    sign * (Math.abs(Number(hours)) * HOUR_MS + Number(minutes) * MINUTE_MS)
  )
}

/**
 * Timestamp of an export (`2025-03-15 10:00:00`, `2025-03-15 10:00:00 UTC`,
 * `2025-03-15T10:00:00Z`, `25-03-15 10:00:00`, `2025-03-15T11:00:00+01:00`)
 * to `YYYY-MM-DDTHH:mm:ssZ`. Read as UTC unless it writes its own offset: no
 * local time zone is involved. Null if invalid.
 */
export function parseUtcTimestamp(text: string): string | null {
  const match = TIMESTAMP.exec(text.trim())
  if (!match) return null
  const year =
    match[1].length === 2 ? 2000 + Number(match[1]) : Number(match[1])
  const [month, day, hour, minute, second] = match.slice(2, 7).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null
  }
  const instant = new Date(date.getTime() - offsetMs(match[7], match[8]))
  return instant.toISOString().replace('.000Z', 'Z')
}

/** Upper-case ticker, or null when empty, too long or not a ticker. */
export function parseTicker(text: string): string | null {
  const ticker = text.trim().toUpperCase()
  if (ticker === '' || ticker.length > MAX_TICKER_LENGTH) return null
  return /^[A-Z0-9][A-Z0-9._-]*$/.test(ticker) ? ticker : null
}

/** Operation type → kind, from a table keyed by `headerKey` form. */
export function kindOf(
  table: Readonly<Record<string, CryptoMovementKind>>,
  operation: string,
): { kind: CryptoMovementKind; known: boolean } {
  const kind = table[headerKey(operation)]
  return kind ? { kind, known: true } : { kind: 'other', known: false }
}

export function cell(
  fields: string[],
  columns: Map<string, number>,
  name: string,
): string {
  const position = columns.get(name)
  return position === undefined ? '' : (fields[position] ?? '').trim()
}

/** A record under the header whose width and time were read. */
export interface DatedRecord {
  lineNumber: number
  fields: string[]
  /** `time` column, as an ISO instant. */
  occurredAt: string
  /** Lists a problem of this line in the preview. */
  issue: (message: string) => void
}

/**
 * The records under `header` whose width is right and whose `time` cell
 * reads, the others listed in `issues` (« Date illisible »).
 */
export function* datedRecords(
  records: CsvRecord[],
  header: HeaderMatch,
  issues: ParseIssue[],
): Generator<DatedRecord> {
  for (const { lineNumber, fields } of records.slice(header.index + 1)) {
    const issue = (message: string) => issues.push({ lineNumber, message })
    const width = widthIssue(fields, header)
    if (width) {
      issue(width)
      continue
    }
    const occurredAt = parseUtcTimestamp(cell(fields, header.columns, 'time'))
    if (!occurredAt) {
      issue('Date illisible')
      continue
    }
    yield { lineNumber, fields, occurredAt, issue }
  }
}
