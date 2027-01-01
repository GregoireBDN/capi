import type { CryptoImportFormat } from '#/database/schema/domain-enums'
import { type FileReader, FileReaders } from '#/common/files/file-reader'
import { type CsvRecord, readCsv } from '#/common/files/read-csv'
import type { CryptoParseResult } from '../crypto-import.types'
import { findBinanceHeader, parseBinanceCsv } from './binance.parser'
import { findBitpandaHeader, parseBitpandaCsv } from './bitpanda.parser'
import { findBitstampHeader, parseBitstampCsv } from './bitstamp.parser'
import { findCoinbaseHeader, parseCoinbaseCsv } from './coinbase.parser'
import { HEADER_SEARCH_LINES } from './common'
import { findCryptoComHeader, parseCryptoComCsv } from './crypto-com.parser'
import { findKrakenHeader, parseKrakenCsv } from './kraken.parser'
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
    super('Not a known crypto export')
  }
}

/**
 * A crypto export as its readers see it: the text (UTF-8, BOM dropped) and
 * its first records, where the header is looked for. The whole file is read
 * once, by the reader that accepts it (#859).
 */
export interface CryptoFile {
  text: string
  records: CsvRecord[]
}

export function cryptoFileOf(buffer: Buffer): CryptoFile {
  const text = new TextDecoder('utf-8').decode(buffer)
  const { records } = readCsv(text, ',', { maxRecords: HEADER_SEARCH_LINES })
  return { text, records }
}

type CryptoExportReader = FileReader<
  CryptoFile,
  CryptoParseResult,
  CryptoImportFormat
>

type PurchaseHistoryReader = FileReader<
  CryptoFile,
  PurchaseHistory | null,
  PurchaseHistory['format']
>

/** A Ledger Live operations history, on a wallet account (#426). */
const ledgerLiveReader: CryptoExportReader = {
  format: 'ledger_live_csv',
  accepts: (file) => findLedgerLiveHeader(file.records) !== null,
  read: (file) => parseLedgerLiveCsv(file.text),
}

/** Binance's « Transactions » export, French or English. */
const binanceReader: CryptoExportReader = {
  format: 'binance_csv',
  accepts: (file) => findBinanceHeader(file.records) !== null,
  read: (file) => parseBinanceCsv(file.text),
}

/** Coinbase's transactions export, its preamble skipped unread (#128). */
const coinbaseReader: CryptoExportReader = {
  format: 'coinbase_csv',
  accepts: (file) => findCoinbaseHeader(file.records) !== null,
  read: (file) => parseCoinbaseCsv(file.text),
}

/** Kraken's « Ledgers » (#1954). */
const krakenReader: CryptoExportReader = {
  format: 'kraken_csv',
  accepts: (file) => findKrakenHeader(file.records) !== null,
  read: (file) => parseKrakenCsv(file.text),
}

/** Bitpanda's history, its preamble skipped unread (#1954). */
const bitpandaReader: CryptoExportReader = {
  format: 'bitpanda_csv',
  accepts: (file) => findBitpandaHeader(file.records) !== null,
  read: (file) => parseBitpandaCsv(file.text),
}

/** Crypto.com App's crypto wallet (#1954). */
const cryptoComReader: CryptoExportReader = {
  format: 'crypto_com_csv',
  accepts: (file) => findCryptoComHeader(file.records) !== null,
  read: (file) => parseCryptoComCsv(file.text),
}

/** Bitstamp's transactions (#1954). */
const bitstampReader: CryptoExportReader = {
  format: 'bitstamp_csv',
  accepts: (file) => findBitstampHeader(file.records) !== null,
  read: (file) => parseBitstampCsv(file.text),
}

/** Binance « Achats avec carte » (#904). */
const binanceCardReader: PurchaseHistoryReader = {
  format: 'binance_card',
  accepts: (file) => findCardHeader(file.records) !== null,
  read: (file) => parsePurchaseHistory(file.text),
}

/** Binance « Achats récurrents » (#904). */
const binanceRecurringReader: PurchaseHistoryReader = {
  format: 'binance_recurring',
  accepts: (file) => findRecurringHeader(file.records) !== null,
  read: (file) => parsePurchaseHistory(file.text),
}

/** The movement exports, in the order a file is recognised (#974). */
export const CRYPTO_EXPORT_READERS = new FileReaders([
  ledgerLiveReader,
  binanceReader,
  coinbaseReader,
  krakenReader,
  bitpandaReader,
  cryptoComReader,
  bitstampReader,
])

/** The purchase histories that fill the costs of an export (#904). */
export const PURCHASE_HISTORY_READERS = new FileReaders([
  binanceCardReader,
  binanceRecurringReader,
])

/**
 * Parses a crypto export with the reader whose header it carries: an exchange's
 * (#128, #1954) or Ledger Live's (#426). Pure: no I/O, no logging.
 */
export function parseCryptoExport(buffer: Buffer): CryptoParseResult {
  const file = cryptoFileOf(buffer)
  const reader = CRYPTO_EXPORT_READERS.find(file)
  if (!reader) throw new UnsupportedCryptoExportError()
  return reader.read(file)
}

/**
 * A Binance purchase history (« Achats avec carte » or « Achats récurrents »,
 * #904), or null when the file is not one.
 */
export function parsePurchaseHistoryExport(
  buffer: Buffer,
): PurchaseHistory | null {
  const file = cryptoFileOf(buffer)
  return PURCHASE_HISTORY_READERS.find(file)?.read(file) ?? null
}
