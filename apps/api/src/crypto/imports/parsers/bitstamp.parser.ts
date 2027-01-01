import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { FIAT_TICKERS } from '../assets'
import type { CryptoParseResult, ParsedMovement } from '../crypto-import.types'
import { formatQuantity, parseQuantity, quantityToCents } from '../quantity'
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
 * Bitstamp's « Transactions » export, one line per operation:
 *
 *     ID,Account,Type,Subtype,Datetime,Amount,Amount currency,Value,
 *     Value currency,Rate,Rate currency,Fee,Fee currency,Order ID
 *
 * Instants are UTC (`2025-03-15T10:00:00Z`); every number is unsigned, the
 * type and subtype say which way. A `Market` line is a trade: `Amount` of a
 * coin for `Value` of euros or of another coin, its fee on the value's side.
 * Columns follow public descriptions of the file: to confirm on a real one.
 */

const ALIASES = {
  id: ['id'],
  time: ['datetime'],
  type: ['type'],
  subtype: ['subtype'],
  amount: ['amount'],
  asset: ['amount currency'],
  value: ['value'],
  currency: ['value currency'],
  fee: ['fee'],
  feeAsset: ['fee currency'],
} as const

const REQUIRED = [
  'time',
  'type',
  'subtype',
  'amount',
  'asset',
  'value',
  'currency',
] as const

const KINDS: Readonly<Record<string, CryptoMovementKind>> = {
  deposit: 'deposit',
  'ripple deposit': 'deposit',
  withdrawal: 'withdrawal',
  'ripple payment': 'withdrawal',
  'staking reward': 'income',
}

/** A quantity of a coin or a currency, unsigned. */
interface Side {
  asset: string
  quantity: bigint
}

const NO_FEE: Side = { asset: '', quantity: 0n }

export function findBitstampHeader(
  records: Parameters<typeof findHeader>[0],
): HeaderMatch | null {
  return findHeader(records, ALIASES, REQUIRED)
}

type Move = Pick<
  ParsedMovement,
  'kind' | 'known' | 'asset' | 'quantity' | 'eurCents'
>

/** A trade: bought or sold for euros, or one coin for another. */
function tradeMoves(
  buying: boolean,
  { coin, value, fee }: Record<'coin' | 'value' | 'fee', Side>,
) {
  const charged = (side: Side) => (fee.asset === side.asset ? fee.quantity : 0n)
  // What comes in is net of its fee, what goes out is paid with it.
  const inside = (side: Side) => side.quantity - charged(side)
  const outside = (side: Side) => side.quantity + charged(side)
  const coins = buying ? inside(coin) : -outside(coin)
  const paid = buying ? -outside(value) : inside(value)
  const move = (
    kind: CryptoMovementKind,
    asset: string,
    quantity: bigint,
  ): Move => ({
    kind,
    known: true,
    asset,
    quantity: formatQuantity(quantity),
    eurCents: null,
  })
  if (!FIAT_TICKERS.has(value.asset))
    return [
      move('convert', coin.asset, coins),
      move('convert', value.asset, paid),
    ]
  const eurCents =
    value.asset === 'EUR' ? Math.abs(quantityToCents(paid)) : null
  return [{ ...move(buying ? 'buy' : 'sell', coin.asset, coins), eurCents }]
}

/** The moves of a line, or what is wrong with it. */
function movesOf(
  fields: string[],
  { columns }: HeaderMatch,
  operation: string,
): Move[] | string {
  const text = (name: keyof typeof ALIASES) => cell(fields, columns, name)
  const side = (quantity: string, asset: string): Side | string => {
    const ticker = parseTicker(asset)
    if (!ticker) return 'Actif illisible'
    const read = parseQuantity(quantity)
    return read === null
      ? 'Quantité illisible'
      : { asset: ticker, quantity: read < 0n ? -read : read }
  }
  const coin = side(text('amount'), text('asset'))
  if (typeof coin === 'string') return coin
  const fee = text('fee') === '' ? NO_FEE : side(text('fee'), text('feeAsset'))
  if (typeof fee === 'string') return fee
  const type = text('type').toLowerCase()
  const subtype = text('subtype').toLowerCase()
  if (type === 'market' && (subtype === 'buy' || subtype === 'sell')) {
    const value = side(text('value'), text('currency'))
    if (typeof value === 'string') return value
    return tradeMoves(subtype === 'buy', { coin, value, fee })
  }
  const kind = KINDS[operation.toLowerCase()] ?? KINDS[type]
  const quantity = kind === 'withdrawal' ? -coin.quantity : coin.quantity
  return [
    {
      kind: kind ?? 'other',
      known: kind !== undefined,
      asset: coin.asset,
      quantity: formatQuantity(quantity),
      eurCents: null,
    },
  ]
}

function movementsOf(
  { lineNumber, fields, occurredAt, issue }: DatedRecord,
  header: HeaderMatch,
): ParsedMovement[] {
  const text = (name: keyof typeof ALIASES) =>
    cell(fields, header.columns, name)
  const operation = cleanOperation(`${text('type')} ${text('subtype')}`)
  if (operation === '' || looksLikeKey(operation)) {
    issue(operation === '' ? 'Opération manquante' : 'Ligne illisible')
    return []
  }
  const moves = movesOf(fields, header, operation)
  if (typeof moves === 'string') {
    issue(moves)
    return []
  }
  const ref = cleanRef(text('id'))
  return moves.map((move) => ({
    lineNumber,
    occurredAt,
    wallet: null,
    operation,
    ...move,
    sourceRef: ref === '' ? null : ref,
  }))
}

export function parseBitstampCsv(text: string): CryptoParseResult {
  const { records, issues } = readRecords(text)
  const header = findBitstampHeader(records)
  if (!header) throw new Error('Not a Bitstamp transactions export')
  const movements: ParsedMovement[] = []
  for (const record of datedRecords(records, header, issues))
    movements.push(...movementsOf(record, header))
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { format: 'bitstamp_csv', movements, issues }
}
