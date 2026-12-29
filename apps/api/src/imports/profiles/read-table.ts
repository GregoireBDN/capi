import { type CsvRecord, headerKey, readCsv } from '#/common/files/read-csv'
import { decodeWindows1252 } from '#/imports/parsers/windows-1252'
import { filledLines, headerBelowTop } from './header-line'
import {
  CSV_DELIMITERS,
  type CsvDelimiter,
  type CsvEncoding,
} from './profile.types'

/**
 * Thrown when a file cannot be read as the expected CSV at all (empty, not
 * decodable, a mapped column missing from the header). Problems on single
 * lines are never thrown: they are `ParseIssue`s. The message names columns
 * only, never cells, so it is safe to log and to show.
 */
export class CsvFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CsvFormatError'
  }
}

const UTF8_BOM = [0xef, 0xbb, 0xbf] as const

export interface CsvTable {
  encoding: CsvEncoding
  delimiter: CsvDelimiter
  /**
   * The first non-blank record, or the line naming the columns below the
   * account's own lines (`headerBelowTop`).
   */
  header: CsvRecord
  /** Header fields normalized with `headerKey`. */
  headerKeys: string[]
  /** Lines left out above the names (#1653); 0 when the header comes first. */
  linesAbove: number
  /** Non-blank records after the header, in file order. */
  records: CsvRecord[]
  /** Lines whose quoted field is never closed (reported, never read). */
  unterminatedLines: number[]
}

/**
 * Decodes `bytes`: `encoding` when given, else UTF-8 when they are valid
 * UTF-8 (a BOM is dropped) and Windows-1252 otherwise.
 */
export function decodeCsv(
  bytes: Buffer,
  encoding: CsvEncoding | null,
): { text: string; encoding: CsvEncoding } {
  const hasBom =
    bytes.length >= 3 && UTF8_BOM.every((byte, i) => bytes[i] === byte)
  if (encoding === 'windows-1252' && !hasBom) {
    return { text: decodeWindows1252(bytes), encoding }
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { text, encoding: 'utf-8' }
  } catch {
    if (encoding === 'utf-8' || hasBom) {
      throw new CsvFormatError('The file is not valid UTF-8')
    }
    return { text: decodeWindows1252(bytes), encoding: 'windows-1252' }
  }
}

/**
 * The delimiter of a header line: the candidate splitting it into the most
 * fields outside quotes (`;` first on a tie, the CIC's and the French one).
 */
export function detectDelimiter(text: string): CsvDelimiter {
  const [first] = filledLines(text, 1)
  const firstLine = first ? text.slice(first.at, first.end) : ''
  let best: CsvDelimiter = ';'
  let bestCount = 0
  for (const delimiter of CSV_DELIMITERS) {
    const count = countOutsideQuotes(firstLine, delimiter)
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }
  return best
}

function countOutsideQuotes(line: string, char: string): number {
  let count = 0
  let inQuotes = false
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes
    else if (ch === char && !inQuotes) count++
  }
  return count
}

/**
 * Reads `bytes` as a table: decoded, split on the delimiter (detected when
 * null), the first non-blank record as the header unless a line below names
 * the columns.
 *
 * @throws {CsvFormatError} when the file is empty or not decodable.
 */
export function readCsvTable(
  bytes: Buffer,
  options: { encoding: CsvEncoding | null; delimiter: CsvDelimiter | null },
): CsvTable {
  const { text, encoding } = decodeCsv(bytes, options.encoding)
  return tableOf(text, encoding, options.delimiter)
}

interface TableOptions {
  headerOnly?: boolean
  topOnly?: boolean
}

/**
 * The table of already decoded text. With `headerOnly`, only the header is
 * read (`records` is empty): what format detection needs, at the cost of the
 * first lines whatever the file's length (#859). With `topOnly`, the header
 * is the first record whatever is below.
 *
 * @throws {CsvFormatError} when the text is empty, its header unreadable, or
 *   when it holds the tables of several accounts.
 */
export function tableOf(
  text: string,
  encoding: CsvEncoding,
  delimiterOption: CsvDelimiter | null,
  { headerOnly = false, topOnly = false }: TableOptions = {},
): CsvTable {
  const below = topOnly
    ? null
    : headerBelowTop(text, delimiterOption ? [delimiterOption] : CSV_DELIMITERS)
  const delimiter = below?.delimiter ?? delimiterOption ?? detectDelimiter(text)
  const { records, unterminatedLines } = readCsv(text, delimiter, {
    ...(headerOnly ? { maxRecords: 1 } : {}),
    ...(below ? { from: below } : {}),
  })
  const header = records[0]
  if (!header) throw new CsvFormatError('The file is empty')
  if (unterminatedLines.some((line) => line <= header.lineNumber)) {
    throw new CsvFormatError('The header has an unterminated quoted field')
  }
  const headerKeys = header.fields.map(headerKey)
  if (below) refuseSecondTable(headerKeys, records)
  return {
    encoding,
    delimiter,
    header,
    headerKeys,
    linesAbove: below ? below.lineNumber - 1 : 0,
    records: records.slice(1),
    unterminatedLines,
  }
}

/**
 * A bank that writes the account above the columns may put several accounts
 * one after the other (Crédit Agricole): the rows would go to one account.
 */
function refuseSecondTable(headerKeys: string[], records: CsvRecord[]): void {
  const names = headerKeys.join('\n')
  if (
    records.some(
      (record, i) => i > 0 && record.fields.map(headerKey).join('\n') === names,
    )
  ) {
    throw new CsvFormatError(SEVERAL_ACCOUNTS)
  }
}

/** The 400 of a file holding several accounts. */
export const SEVERAL_ACCOUNTS =
  'The file holds several accounts: export one account at a time'

/** « lignes 1 à 7 », listed with the columns not read; [] when none. */
export function linesAboveName(table: CsvTable): string[] {
  if (table.linesAbove === 0) return []
  return [table.linesAbove === 1 ? 'ligne 1' : `lignes 1 à ${table.linesAbove}`]
}

/**
 * The header's columns that `used` does not read, by their name in the file
 * (blank names, such as a trailing separator's, are left out).
 */
export function unusedColumns(table: CsvTable, used: Set<number>): string[] {
  return table.header.fields
    .map((name, index) => ({ name: name.trim(), index }))
    .filter(({ name, index }) => name !== '' && !used.has(index))
    .map(({ name }) => name)
}
