import type { CryptoParseResult } from '../crypto-import.types'
import { findBinanceHeader, parseBinanceCsv } from './binance.parser'
import { findCoinbaseHeader, parseCoinbaseCsv } from './coinbase.parser'
import { readCsv } from '#/imports/history/csv'
import { HEADER_SEARCH_LINES } from './common'
import { findLedgerLiveHeader, parseLedgerLiveCsv } from './ledger-live.parser'
import {
  findCardHeader,
  findRecurringHeader,
  parsePurchaseHistory,
  type PurchaseHistory,
} from './binance-purchases.parser'

/** Thrown when a file is none of the supported crypto exports. */
export class UnsupportedCryptoExportError extends Error {
  constructor() {
    super('Not a Binance, Coinbase or Ledger Live export')
  }
}

/**
 * Decodes a crypto export (UTF-8, BOM dropped) and parses it with the
 * parser whose header it carries: Binance, Coinbase (#128) or Ledger Live
 * (#426). Pure: no I/O, no logging.
 */
export function parseCryptoExport(buffer: Buffer): CryptoParseResult {
  const text = new TextDecoder('utf-8').decode(buffer)
  // The header is among the first records: only those are read here, and
  // the whole file once, by the parser (#859).
  const { records } = readCsv(text, ',', { maxRecords: HEADER_SEARCH_LINES })
  if (findLedgerLiveHeader(records)) return parseLedgerLiveCsv(text)
  if (findBinanceHeader(records)) return parseBinanceCsv(text)
  if (findCoinbaseHeader(records)) return parseCoinbaseCsv(text)
  throw new UnsupportedCryptoExportError()
}

/**
 * A Binance purchase history (« Achats avec carte » or « Achats récurrents »,
 * #904), or null when the file is not one. Like `parseCryptoExport`, only
 * the first records are read to find the header.
 */
export function parsePurchaseHistoryExport(
  buffer: Buffer,
): PurchaseHistory | null {
  const text = new TextDecoder('utf-8').decode(buffer)
  const { records } = readCsv(text, ',', { maxRecords: HEADER_SEARCH_LINES })
  if (!findCardHeader(records) && !findRecurringHeader(records)) return null
  return parsePurchaseHistory(text)
}
