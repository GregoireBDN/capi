import { expect } from 'vitest'
import { describeFileReaders } from '#/imports/testing/file-reader-contract'
import {
  BITPANDA_LINES,
  BITSTAMP_LINES,
  bitpandaCsv,
  bitstampCsv,
  CRYPTO_COM_LINES,
  cryptoComCsv,
  KRAKEN_LINES,
  krakenCsv,
  BINANCE_CARD_PURCHASES,
  BINANCE_EARLY,
  BINANCE_RECURRING_PLANS,
  binanceCardCsv,
  binanceCsv,
  binanceRecurringCsv,
  COINBASE_2025,
  coinbaseCsv,
  LEDGER_LIVE_LINES,
  ledgerLiveCsv,
} from '../testing/crypto-fixtures'
import {
  CRYPTO_EXPORT_READERS,
  type CryptoFile,
  cryptoFileOf,
  PURCHASE_HISTORY_READERS,
} from './detect'

const file = (text: string): CryptoFile => cryptoFileOf(Buffer.from(text))

/** Files that are none of the crypto exports. */
const others = (): CryptoFile[] => [
  file(''),
  cryptoFileOf(Buffer.from([0, 255, 1, 254, 2, 253])),
  file('Date;Date de valeur;Débit;Crédit;Libellé;Solde\n'),
  file('date,amount,label\n2026-01-02,-12.5,ZZ\n'),
]

describeFileReaders('Crypto export', {
  readers: CRYPTO_EXPORT_READERS,
  samples: () => [
    { format: 'binance_csv', file: file(binanceCsv(BINANCE_EARLY)) },
    { format: 'coinbase_csv', file: file(coinbaseCsv(COINBASE_2025)) },
    { format: 'ledger_live_csv', file: file(ledgerLiveCsv(LEDGER_LIVE_LINES)) },
    { format: 'kraken_csv', file: file(krakenCsv(KRAKEN_LINES)) },
    { format: 'bitpanda_csv', file: file(bitpandaCsv(BITPANDA_LINES)) },
    { format: 'crypto_com_csv', file: file(cryptoComCsv(CRYPTO_COM_LINES)) },
    { format: 'bitstamp_csv', file: file(bitstampCsv(BITSTAMP_LINES)) },
  ],
  others: () => [
    ...others(),
    file(binanceCardCsv(BINANCE_CARD_PURCHASES)),
    file(binanceRecurringCsv(BINANCE_RECURRING_PLANS)),
  ],
  check: (reading, format) => {
    expect(reading.format).toBe(format)
    expect(reading.movements.length).toBeGreaterThan(0)
  },
})

describeFileReaders('Binance purchase history', {
  readers: PURCHASE_HISTORY_READERS,
  samples: () => [
    {
      format: 'binance_card',
      file: file(binanceCardCsv(BINANCE_CARD_PURCHASES)),
    },
    {
      format: 'binance_recurring',
      file: file(binanceRecurringCsv(BINANCE_RECURRING_PLANS)),
    },
  ],
  others: () => [
    ...others(),
    file(binanceCsv(BINANCE_EARLY)),
    file(ledgerLiveCsv(LEDGER_LIVE_LINES)),
  ],
  check: (reading, format) => expect(reading?.format).toBe(format),
})
