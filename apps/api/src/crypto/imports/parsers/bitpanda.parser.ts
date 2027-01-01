import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { FIAT_TICKERS } from '../assets'
import type { CryptoParseResult, ParsedMovement } from '../crypto-import.types'
import { formatQuantity, parseMoneyCents, parseQuantity } from '../quantity'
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
 * Bitpanda's history (« Historique › Exporter › CSV »). It starts with a
 * preamble naming the account holder: every line before the header row is
 * skipped unread. One line per operation:
 *
 *     Transaction ID,Timestamp,Transaction Type,In/Out,Amount Fiat,Fiat,
 *     Amount Asset,Asset,Asset market price,Asset market price currency,
 *     Asset class,Product ID,Fee,Fee asset,Spread,Spread Currency,Tax Fiat
 *
 * Timestamps write their offset (`2025-03-15T11:00:00+01:00`), quantities are
 * unsigned (`In/Out` says which way), an empty cell is `-`. Shares and metals
 * are in the same file: they are not crypto, and listed as left out.
 * Columns follow public descriptions of the file: to confirm on a real one.
 */

const ALIASES = {
  id: ['transaction id'],
  time: ['timestamp'],
  type: ['transaction type'],
  way: ['in/out'],
  money: ['amount fiat'],
  currency: ['fiat'],
  quantity: ['amount asset'],
  asset: ['asset'],
  family: ['asset class'],
  fee: ['fee'],
  feeAsset: ['fee asset'],
} as const

const REQUIRED = [
  'time',
  'type',
  'way',
  'money',
  'currency',
  'quantity',
  'asset',
] as const

/** What is read besides coins: the account's euros. */
const FAMILIES: ReadonlySet<string> = new Set(['', 'cryptocurrency', 'fiat'])

const KINDS: Readonly<Record<string, CryptoMovementKind>> = {
  buy: 'buy',
  sell: 'sell',
  deposit: 'deposit',
  withdrawal: 'withdrawal',
  reward: 'income',
  'transfer(stake)': 'transfer_internal',
  'transfer(unstake)': 'transfer_internal',
}

export function findBitpandaHeader(
  records: Parameters<typeof findHeader>[0],
): HeaderMatch | null {
  return findHeader(records, ALIASES, REQUIRED)
}

/** A cell of this file, its `-` being an empty one. */
const reader =
  (fields: string[], { columns }: HeaderMatch) =>
  (name: keyof typeof ALIASES): string => {
    const text = cell(fields, columns, name)
    return text === '-' ? '' : text
  }

/** A plain `transfer` is coins that came or left, whatever the reason. */
function kindOf(operation: string, outgoing: boolean) {
  if (operation === 'transfer') return outgoing ? 'withdrawal' : 'deposit'
  return KINDS[operation]
}

/** What moved: a quantity of a coin, or of the account's euros. */
function movedOf(text: ReturnType<typeof reader>) {
  const quantity = parseQuantity(text('quantity') || '0')
  if (quantity !== null && quantity !== 0n)
    return { asset: parseTicker(text('asset')), quantity }
  return {
    asset: parseTicker(text('currency')),
    quantity: parseQuantity(text('money')),
  }
}

function readLine(
  { lineNumber, fields, occurredAt, issue }: DatedRecord,
  header: HeaderMatch,
): ParsedMovement | null {
  const text = reader(fields, header)
  const operation = cleanOperation(text('type')).toLowerCase()
  const refused = (message: string) => {
    issue(message)
    return null
  }
  if (operation === '') return refused('Opération manquante')
  if (looksLikeKey(operation)) return refused('Ligne illisible')
  if (!FAMILIES.has(text('family').toLowerCase()))
    return refused('Pas une crypto')
  const { asset, quantity } = movedOf(text)
  if (!asset) return refused('Actif illisible')
  if (quantity === null) return refused('Quantité illisible')

  const outgoing = text('way').toLowerCase() === 'outgoing'
  const out = operation === 'sell' || (operation !== 'buy' && outgoing)
  const kind = kindOf(operation, outgoing)
  // A withdrawal's fee, in the coin sent, comes on top of it.
  const sameFee = parseTicker(text('feeAsset')) === asset
  const fee = out && sameFee ? (parseQuantity(text('fee') || '0') ?? 0n) : 0n
  const trade = kind === 'buy' || kind === 'sell'
  const inEur = trade && text('currency').toUpperCase() === 'EUR'
  const money = inEur ? parseMoneyCents(text('money')) : null
  if (inEur && money === null) return refused('Montant illisible')
  const ref = cleanRef(text('id'))
  return {
    lineNumber,
    occurredAt,
    wallet: null,
    operation,
    kind: kind ?? 'other',
    known: kind !== undefined,
    asset,
    quantity: formatQuantity(out ? -quantity - fee : quantity),
    eurCents: money === null || FIAT_TICKERS.has(asset) ? null : money,
    sourceRef: ref === '' ? null : ref,
  }
}

export function parseBitpandaCsv(text: string): CryptoParseResult {
  const { records, issues } = readRecords(text)
  const header = findBitpandaHeader(records)
  if (!header) throw new Error('Not a Bitpanda history export')
  const movements: ParsedMovement[] = []
  for (const record of datedRecords(records, header, issues)) {
    const movement = readLine(record, header)
    if (movement) movements.push(movement)
  }
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { format: 'bitpanda_csv', movements, issues }
}
