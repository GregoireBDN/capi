import { describe, expect, it } from 'vitest'
import { computeHoldings } from '../holdings'
import { knownAsset } from '../assets'
import type { CryptoParseResult } from '../crypto-import.types'
import {
  BITPANDA_HOLDER,
  BITPANDA_LINES,
  BITSTAMP_LINES,
  CRYPTO_COM_LINES,
  KRAKEN_LINES,
  bitpandaCsv,
  bitstampCsv,
  cryptoComCsv,
  krakenCsv,
} from '../testing/crypto-fixtures'
import { parseBitpandaCsv } from './bitpanda.parser'
import { parseBitstampCsv } from './bitstamp.parser'
import { parseCryptoComCsv } from './crypto-com.parser'
import { parseKrakenCsv } from './kraken.parser'

const told = ({ movements }: CryptoParseResult) =>
  movements.map((m) => [m.operation, m.kind, m.asset, m.quantity, m.eurCents])

/** What is held once the file is in, per coin, with what it cost. */
const held = ({ movements }: CryptoParseResult) =>
  Object.fromEntries(
    computeHoldings(movements, knownAsset).map((holding) => [
      holding.symbol,
      [holding.quantity, holding.investedCents],
    ]),
  )

describe('parseKrakenCsv', () => {
  const read = parseKrakenCsv(krakenCsv(KRAKEN_LINES))

  it('reads the sides of a trade, its fee, and everyone’s tickers', () => {
    expect(read.format).toBe('kraken_csv')
    expect(read.issues).toEqual([])
    expect(told(read)).toEqual([
      ['deposit', 'deposit', 'EUR', '300', null],
      ['trade tradespot', 'buy', 'EUR', '-200.52', null],
      ['trade tradespot', 'buy', 'BTC', '0.004', null],
      ['spend', 'convert', 'BTC', '-0.001', null],
      ['receive', 'convert', 'ETH', '0.02', null],
      ['transfer spottostaking', 'transfer_internal', 'DOT', '-5', null],
      ['transfer stakingfromspot', 'transfer_internal', 'DOT', '5', null],
      ['earn reward', 'income', 'DOT', '0.009', null],
      ['withdrawal', 'withdrawal', 'BTC', '-0.00101', null],
      ['mystery', 'other', 'BTC', '0.1', null],
    ])
    expect(read.movements.at(-1)!.known).toBe(false)
  })

  it('leaves out a line without a txid: nothing moved', () => {
    expect(read.movements[0].lineNumber).toBe(3)
  })

  it('gives each coin what it cost, a swap carrying it over', () => {
    const known = { ...read, movements: read.movements.slice(0, -1) }
    expect(held(known)).toEqual({
      BTC: ['0.00199', 9976],
      ETH: ['0.02', 5013],
      DOT: ['0.009', 0],
    })
  })

  it('reports a line it cannot read and keeps going', () => {
    const { movements, issues } = parseKrakenCsv(
      krakenCsv([
        ['L1', 'R1', 'yesterday', 'deposit', '', 'ZEUR', '1', '0'],
        ['L2', 'R2', '2025-03-01 09:00:00', 'deposit', '', 'ZEUR', 'x', '0'],
        ['L3', 'R3', '2025-03-01 09:00:00', 'deposit', '', '¤', '1', '0'],
        ['L4', 'R4', '2025-03-01 09:00:00', '', '', 'ZEUR', '1', '0'],
        ['L5', 'R5', '2025-03-01 09:00:00', 'deposit', '', 'ZEUR', '1', '0'],
      ]),
    )
    expect(movements).toHaveLength(1)
    expect(issues.map((issue) => issue.message)).toEqual([
      'Date illisible',
      'Quantité illisible',
      'Actif illisible',
      'Opération manquante',
    ])
  })
})

describe('parseBitpandaCsv', () => {
  const read = parseBitpandaCsv(bitpandaCsv(BITPANDA_LINES))

  it('reads the instants, the signs and the euros', () => {
    expect(read.format).toBe('bitpanda_csv')
    expect(told(read)).toEqual([
      ['deposit', 'deposit', 'EUR', '150', null],
      ['buy', 'buy', 'BTC', '0.002', 10000],
      ['sell', 'sell', 'BTC', '-0.0005', 3000],
      ['withdrawal', 'withdrawal', 'BTC', '-0.00106', null],
      ['reward', 'income', 'SOL', '0.02', null],
      ['transfer(stake)', 'transfer_internal', 'SOL', '-0.02', null],
    ])
    // Winter, then summer: the file writes its own offset.
    expect(read.movements[1].occurredAt).toBe('2025-03-01T09:05:00Z')
    expect(read.movements[2].occurredAt).toBe('2025-07-02T08:05:00Z')
    expect(held(read)).toEqual({
      BTC: ['0.00044', 2200],
      SOL: ['0.02', 0],
    })
  })

  it('says a metal or a share is left out', () => {
    expect(read.issues).toEqual([{ lineNumber: 12, message: 'Pas une crypto' }])
  })

  it('never keeps the account holder of the preamble', () => {
    expect(JSON.stringify(read)).not.toContain(BITPANDA_HOLDER)
  })
})

describe('parseCryptoComCsv', () => {
  const read = parseCryptoComCsv(cryptoComCsv(CRYPTO_COM_LINES))

  it('reads a line with two sides as what it is', () => {
    expect(read.format).toBe('crypto_com_csv')
    expect(read.issues).toEqual([])
    expect(told(read)).toEqual([
      ['crypto_purchase', 'buy', 'CRO', '500', 4500],
      ['viban_purchase', 'buy', 'BTC', '0.002', 10000],
      ['crypto_exchange', 'convert', 'CRO', '-100', null],
      ['crypto_exchange', 'convert', 'ETH', '0.005', null],
      ['crypto_earn_program_created', 'transfer_internal', 'CRO', '-200', 1800],
      ['crypto_earn_interest_paid', 'income', 'CRO', '1.5', 12],
      ['crypto_viban_exchange', 'sell', 'BTC', '-0.0005', 2600],
      ['crypto_withdrawal', 'withdrawal', 'BTC', '-0.001', 5000],
      ['crypto_transfer', 'deposit', 'ETH', '0.001', 200],
    ])
  })

  it('flags a kind it does not know, and reads no description', () => {
    const { movements } = parseCryptoComCsv(
      cryptoComCsv([
        ['2025-03-01 10:00:00', 'CRO', '5', '', '', '0.4', 'brand_new_thing'],
      ]),
    )
    expect(movements[0]).toMatchObject({ kind: 'other', known: false })
    expect(JSON.stringify(movements)).not.toContain('Synthetic description')
  })
})

describe('parseBitstampCsv', () => {
  const read = parseBitstampCsv(bitstampCsv(BITSTAMP_LINES))

  it('signs the lines and puts the fee in the cost', () => {
    expect(read.format).toBe('bitstamp_csv')
    expect(read.issues).toEqual([])
    expect(told(read)).toEqual([
      ['Deposit', 'deposit', 'EUR', '200', null],
      ['Market Buy', 'buy', 'BTC', '0.002', 10040],
      ['Market Sell', 'sell', 'BTC', '-0.0005', 2690],
      ['Market Buy', 'convert', 'ETH', '0.01', null],
      ['Market Buy', 'convert', 'BTC', '-0.000401', null],
      ['Withdrawal', 'withdrawal', 'BTC', '-0.0005', null],
      ['Staking reward', 'income', 'ETH', '0.0001', null],
    ])
  })

  it('keeps no euros of a trade in another currency', () => {
    const { movements } = parseBitstampCsv(
      bitstampCsv([
        [
          'Market',
          'Buy',
          '2025-03-01T10:05:00Z',
          '1',
          'ETH',
          '2000',
          'USD',
          '',
          '',
        ],
      ]),
    )
    expect(movements).toHaveLength(1)
    expect(movements[0].eurCents).toBeNull()
  })
})
