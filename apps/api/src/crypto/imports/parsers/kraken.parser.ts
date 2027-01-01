import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { FIAT_TICKERS } from '../assets'
import type { CryptoParseResult, ParsedMovement } from '../crypto-import.types'
import { formatQuantity, parseQuantity } from '../quantity'
import {
  cell,
  cleanOperation,
  cleanRef,
  type DatedRecord,
  datedRecords,
  findHeader,
  type HeaderMatch,
  looksLikeKey,
  parseTicker,
  readRecords,
} from './common'

/**
 * Kraken's « Ledgers » export, one line per balance change, comma separated,
 * quoted:
 *
 *     txid,refid,time,type,subtype,aclass,asset,amount,fee,balance
 *
 * (newer files add `subclass` and `wallet`). Times are UTC
 * (`2025-03-15 10:00:00`), `amount` is signed and `fee`, in the line's own
 * asset, comes on top of it. The lines of one trade share their `refid`. A
 * line without `txid` is a request that has not gone through: it moved
 * nothing. Tickers are Kraken's own (`XXBT`, `ZEUR`, `DOT28.S` once staked).
 * Columns follow Kraken's support pages: to confirm on a real export.
 */

const ALIASES = {
  txid: ['txid'],
  refid: ['refid'],
  time: ['time'],
  type: ['type'],
  subtype: ['subtype'],
  asset: ['asset'],
  amount: ['amount'],
  fee: ['fee'],
} as const

const REQUIRED = [
  'txid',
  'refid',
  'time',
  'type',
  'asset',
  'amount',
  'fee',
] as const

/** Kraken's own tickers → everyone's. */
const TICKERS: Readonly<Record<string, string>> = {
  XBT: 'BTC',
  XXBT: 'BTC',
  XDG: 'DOGE',
  XXDG: 'DOGE',
  XETC: 'ETC',
  XETH: 'ETH',
  ETH2: 'ETH',
  XLTC: 'LTC',
  XMLN: 'MLN',
  XREP: 'REP',
  XXLM: 'XLM',
  XXMR: 'XMR',
  XXRP: 'XRP',
  XZEC: 'ZEC',
  ZAUD: 'AUD',
  ZCAD: 'CAD',
  ZEUR: 'EUR',
  ZGBP: 'GBP',
  ZJPY: 'JPY',
  ZUSD: 'USD',
}

/** Staked, in reward or on hold (`DOT28.S`, `SOL.F`, `USDC.M`): same coin. */
const HELD_ELSEWHERE = /^([A-Z0-9]+?)(?:\d{2})?\.(?:S|M|P|F|B|HOLD)$/

function everyonesTicker(text: string): string | null {
  const ticker = parseTicker(text)
  if (!ticker) return null
  const plain = HELD_ELSEWHERE.exec(ticker)?.[1] ?? ticker
  return TICKERS[plain] ?? plain
}

/** Types read by their name alone; trades are told by their two sides. */
const KINDS: Readonly<Record<string, CryptoMovementKind>> = {
  deposit: 'deposit',
  withdrawal: 'withdrawal',
  staking: 'income',
  dividend: 'income',
  reward: 'income',
  'invite bonus': 'income',
  'earn reward': 'income',
  'earn allocation': 'transfer_internal',
  'earn deallocation': 'transfer_internal',
  'earn autoallocation': 'transfer_internal',
  'earn migration': 'transfer_internal',
  'transfer spottostaking': 'transfer_internal',
  'transfer stakingtospot': 'transfer_internal',
  'transfer spotfromstaking': 'transfer_internal',
  'transfer stakingfromspot': 'transfer_internal',
  'transfer spottofutures': 'transfer_internal',
  'transfer spotfromfutures': 'transfer_internal',
  rollover: 'fee',
}

const TRADES: ReadonlySet<string> = new Set([
  'trade',
  'spend',
  'receive',
  'conversion',
])

interface KrakenLine {
  record: DatedRecord
  txid: string
  refid: string
  type: string
  operation: string
  asset: string
  quantity: bigint
}

export function findKrakenHeader(
  records: Parameters<typeof findHeader>[0],
): HeaderMatch | null {
  return findHeader(records, ALIASES, REQUIRED)
}

/** The line read, or null with its problem said. */
function readLine(
  record: DatedRecord,
  columns: HeaderMatch['columns'],
): KrakenLine | null {
  const text = (name: keyof typeof ALIASES) =>
    cell(record.fields, columns, name)
  const type = text('type').toLowerCase()
  const operation = cleanOperation(`${type} ${text('subtype').toLowerCase()}`)
  if (type === '' || looksLikeKey(operation)) {
    record.issue(type === '' ? 'Opération manquante' : 'Ligne illisible')
    return null
  }
  const asset = everyonesTicker(text('asset'))
  if (!asset) {
    record.issue('Actif illisible')
    return null
  }
  const amount = parseQuantity(text('amount'))
  const fee = parseQuantity(text('fee') || '0')
  if (amount === null || fee === null) {
    record.issue('Quantité illisible')
    return null
  }
  return {
    record,
    txid: cleanRef(text('txid')),
    refid: cleanRef(text('refid')),
    type,
    operation,
    asset,
    quantity: amount - fee,
  }
}

/** What each trade moved, by its `refid`: bought, sold or swapped. */
function tradeKinds(lines: readonly KrakenLine[]) {
  const kinds = new Map<string, CryptoMovementKind>()
  for (const { type, refid, asset, quantity } of lines) {
    if (!TRADES.has(type)) continue
    if (FIAT_TICKERS.has(asset))
      kinds.set(refid, quantity < 0n ? 'buy' : 'sell')
    else if (!kinds.has(refid)) kinds.set(refid, 'convert')
  }
  return kinds
}

function kindOfLine(
  line: KrakenLine,
  trades: ReadonlyMap<string, CryptoMovementKind>,
): CryptoMovementKind | undefined {
  if (TRADES.has(line.type)) return trades.get(line.refid)
  return KINDS[line.operation] ?? KINDS[line.type]
}

export function parseKrakenCsv(text: string): CryptoParseResult {
  const { records, issues } = readRecords(text)
  const header = findKrakenHeader(records)
  if (!header) throw new Error('Not a Kraken ledgers export')

  const lines: KrakenLine[] = []
  for (const record of datedRecords(records, header, issues)) {
    if (cell(record.fields, header.columns, 'txid') === '') continue
    const line = readLine(record, header.columns)
    if (line && line.quantity !== 0n) lines.push(line)
  }
  const trades = tradeKinds(lines)
  const movements = lines.map((line): ParsedMovement => {
    const kind = kindOfLine(line, trades)
    return {
      lineNumber: line.record.lineNumber,
      occurredAt: line.record.occurredAt,
      wallet: null,
      operation: line.operation,
      kind: kind ?? 'other',
      known: kind !== undefined,
      asset: line.asset,
      quantity: formatQuantity(line.quantity),
      eurCents: null,
      sourceRef: line.txid,
    }
  })
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { format: 'kraken_csv', movements, issues }
}
