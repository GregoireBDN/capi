import { headerKey } from '#/common/files/read-csv'
import { isBnpCsv } from '#/imports/parsers/bnp-csv.parser'
import { isLclCsv } from '#/imports/parsers/lcl-csv.parser'
import { isTradeRepublicHeader } from '#/imports/parsers/trade-republic-csv.parser'
import type { CsvEncoding, CsvProfile, StoredCsvProfile } from './profile.types'
import { decodeCsv, tableOf } from './read-table'
import { standardProfileFor } from './standard-format'

/**
 * Which reader a CSV file is for (#431): the CIC export, the standard
 * format, or a saved profile whose header is exactly the file's. Pure.
 */
export type DetectedFormat =
  | { source: 'cic_csv' }
  | { source: 'standard_csv'; profile: CsvProfile }
  | { source: 'csv_profile'; profile: StoredCsvProfile }
  | { source: 'bnp_csv' | 'lcl_csv' | 'trade_republic_csv' }

/** Header keys of the CIC export that tell it apart (`Débit` and `Crédit`). */
const CIC_KEYS = ['date', 'debit', 'credit', 'libelle'] as const

/** Trailing blank names (a trailing separator) do not count. */
function trimHeaderKeys(keys: string[]): string[] {
  const out = [...keys]
  while (out.length > 0 && out[out.length - 1] === '') out.pop()
  return out
}

function sameHeader(a: string[], b: string[]): boolean {
  const x = trimHeaderKeys(a)
  const y = trimHeaderKeys(b)
  return x.length === y.length && x.every((key, i) => key === y[i])
}

/**
 * Header keys of a file under each reading option. The file is decoded once
 * per encoding and only its first lines are split, however long it is: a
 * file of 5 MB of line breaks read in full once per saved profile took the
 * API down (#859).
 */
export class HeaderReader {
  private readonly decoded = new Map<
    CsvEncoding | null,
    { text: string; encoding: CsvEncoding } | null
  >()

  constructor(private readonly bytes: Buffer) {}

  /**
   * Header keys read with the given options, or null if unreadable; with
   * `topOnly`, those of the first line even when a line below names columns.
   */
  keys(
    options: Pick<CsvProfile, 'encoding' | 'delimiter'>,
    { topOnly = false }: { topOnly?: boolean } = {},
  ): string[] | null {
    const decoded = this.decode(options.encoding)
    if (!decoded) return null
    try {
      return tableOf(decoded.text, decoded.encoding, options.delimiter, {
        headerOnly: true,
        topOnly,
      }).headerKeys
    } catch {
      return null
    }
  }

  /** The file's text, its encoding detected; null if not decodable. */
  text(): string | null {
    return this.decode(null)?.text ?? null
  }

  private decode(encoding: CsvEncoding | null) {
    if (!this.decoded.has(encoding)) {
      let result: { text: string; encoding: CsvEncoding } | null
      try {
        result = decodeCsv(this.bytes, encoding)
      } catch {
        result = null
      }
      this.decoded.set(encoding, result)
    }
    return this.decoded.get(encoding) ?? null
  }
}

/** The saved profile whose header is exactly the file's, if any. */
export function savedProfileOf(
  header: HeaderReader,
  profiles: StoredCsvProfile[],
): StoredCsvProfile | null {
  for (const profile of profiles) {
    const keys = header.keys(profile)
    if (keys && sameHeader(keys, profile.headers)) return profile
  }
  return null
}

/** Whether the header is the CIC export's (`;`, `Débit` and `Crédit`). */
export function isCicHeader(header: HeaderReader): boolean {
  const keys = header.keys(
    { encoding: null, delimiter: ';' },
    { topOnly: true },
  )
  return keys !== null && CIC_KEYS.every((key) => keys.includes(key))
}

/** The standard format the header is in, or null. */
export function standardProfileOf(header: HeaderReader): CsvProfile | null {
  const keys = header.keys({ encoding: null, delimiter: null })
  return keys ? standardProfileFor(keys) : null
}

/**
 * The format of `bytes`, or null when none is recognised. A saved profile is
 * looked for first, so a header the owner mapped by hand keeps its mapping;
 * then the CIC export, then the standard formats.
 */
export function detectFormat(
  bytes: Buffer,
  profiles: StoredCsvProfile[],
): DetectedFormat | null {
  const header = new HeaderReader(bytes)
  const profile = savedProfileOf(header, profiles)
  if (profile) return { source: 'csv_profile', profile }
  if (isCicHeader(header)) return { source: 'cic_csv' }
  const standard = standardProfileOf(header)
  if (standard) return { source: 'standard_csv', profile: standard }
  return bankOwnFormat(header)
}

/** The exports of BNP Paribas, LCL and Trade Republic (#1653, #1654). */
function bankOwnFormat(header: HeaderReader): DetectedFormat | null {
  const text = header.text() ?? ''
  if (isBnpCsv(text)) return { source: 'bnp_csv' }
  if (isLclCsv(text)) return { source: 'lcl_csv' }
  const keys = header.keys({ encoding: null, delimiter: null })
  return keys && isTradeRepublicHeader(keys)
    ? { source: 'trade_republic_csv' }
    : null
}

/** Whether header names (as in the file) are read without a saved profile. */
export function isBuiltInHeader(headerKeys: string[]): boolean {
  const keys = headerKeys.map(headerKey)
  return (
    CIC_KEYS.every((key) => keys.includes(key)) ||
    standardProfileFor(keys) !== null ||
    isTradeRepublicHeader(keys)
  )
}
