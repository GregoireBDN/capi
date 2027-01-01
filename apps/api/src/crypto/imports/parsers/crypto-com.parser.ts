import type { CryptoMovementKind } from '#/database/schema/domain-enums'
import { FIAT_TICKERS } from '../assets'
import type { CryptoParseResult, ParsedMovement } from '../crypto-import.types'
import { formatQuantity, parseMoneyCents, parseQuantity } from '../quantity'
import {
  cell,
  cleanOperation,
  type DatedRecord,
  datedRecords,
  findHeader,
  type HeaderMatch,
  looksLikeKey,
  parseTicker,
  readRecords,
} from './common'

/**
 * Crypto.com App's « Portefeuille crypto » export (not its Exchange), one
 * line per operation:
 *
 *     Timestamp (UTC),Transaction Description,Currency,Amount,To Currency,
 *     To Amount,Native Currency,Native Amount,Native Amount (in USD),
 *     Transaction Kind,Transaction Hash
 *
 * `Amount` is signed; a swap or a purchase from the euro wallet writes what
 * it brought in `To Currency` / `To Amount` on the same line, read here as a
 * second movement. The description (free text) and the transaction hash are
 * never read. Columns follow public descriptions of the file: to confirm on
 * a real one.
 */

const ALIASES = {
  time: ['timestamp (utc)'],
  asset: ['currency'],
  amount: ['amount'],
  toAsset: ['to currency'],
  toAmount: ['to amount'],
  currency: ['native currency'],
  money: ['native amount'],
  kind: ['transaction kind'],
} as const

const REQUIRED = [
  'time',
  'asset',
  'amount',
  'currency',
  'money',
  'kind',
] as const

/** What a kind does to the coins held, when its one line says it all. */
const KINDS: Readonly<Record<string, CryptoMovementKind>> = {
  crypto_purchase: 'buy',
  crypto_deposit: 'deposit',
  exchange_to_crypto_transfer: 'deposit',
  crypto_withdrawal: 'withdrawal',
  crypto_to_exchange_transfer: 'withdrawal',
  crypto_payment: 'sell',
  card_top_up: 'sell',
  card_cashback_reverted: 'fee',
  reimbursement_reverted: 'fee',
  crypto_earn_interest_paid: 'income',
  crypto_earn_extra_interest_paid: 'income',
  mco_stake_reward: 'income',
  supercharger_reward_to_app_credited: 'income',
  'finance.lockup.dpos_compound_interest.crypto_wallet': 'income',
  'finance.dpos.non_compound_interest.crypto_wallet': 'income',
  'finance.dpos.compound_interest.crypto_wallet': 'income',
  rewards_platform_deposit_credited: 'income',
  referral_bonus: 'income',
  referral_gift: 'income',
  referral_card_cashback: 'income',
  transfer_cashback: 'income',
  reimbursement: 'income',
  gift_card_reward: 'income',
  admin_wallet_credited: 'income',
  campaign_reward: 'income',
  dust_conversion_credited: 'convert',
  dust_conversion_debited: 'convert',
  lockup_swap_credited: 'convert',
  lockup_swap_debited: 'convert',
  dynamic_coin_swap_credited: 'convert',
  dynamic_coin_swap_debited: 'convert',
  interest_swap_credited: 'convert',
  interest_swap_debited: 'convert',
  crypto_wallet_swap_credited: 'convert',
  crypto_wallet_swap_debited: 'convert',
  crypto_earn_program_created: 'transfer_internal',
  crypto_earn_program_withdrawn: 'transfer_internal',
  lockup_lock: 'transfer_internal',
  lockup_unlock: 'transfer_internal',
  lockup_upgrade: 'transfer_internal',
  supercharger_deposit: 'transfer_internal',
  supercharger_withdrawal: 'transfer_internal',
  council_node_deposit_created: 'transfer_internal',
  'finance.lockup.dpos_lock.crypto_wallet': 'transfer_internal',
  'finance.dpos.staking.crypto_wallet': 'transfer_internal',
  'finance.dpos.unstaking.crypto_wallet': 'transfer_internal',
  'trading.limit_order.fiat_wallet.purchase_lock': 'transfer_internal',
  'trading.limit_order.fiat_wallet.purchase_unlock': 'transfer_internal',
  'trading.limit_order.fiat_wallet.sell_lock': 'transfer_internal',
}

/** One side of a line: a coin, or euros. */
interface Side {
  asset: string
  quantity: bigint
}

/** A line's parts, before they become movements. */
interface Line {
  operation: string
  from: Side
  to: Side | null
  /** The line's value in euros, null in another currency. */
  eurCents: number | null
}

export function findCryptoComHeader(
  records: Parameters<typeof findHeader>[0],
): HeaderMatch | null {
  return findHeader(records, ALIASES, REQUIRED)
}

function sideOf(asset: string, amount: string): Side | string {
  const ticker = parseTicker(asset)
  if (!ticker) return 'Actif illisible'
  const quantity = parseQuantity(amount)
  return quantity === null ? 'Quantité illisible' : { asset: ticker, quantity }
}

/** The line read, or what is wrong with it. */
function readLine(fields: string[], { columns }: HeaderMatch): Line | string {
  const text = (name: keyof typeof ALIASES) => cell(fields, columns, name)
  const operation = cleanOperation(text('kind'))
  if (operation === '') return 'Opération manquante'
  // Crypto.com's kinds are words joined by `_` and `.`, never one long run.
  if (looksLikeKey(operation)) return 'Ligne illisible'
  const from = sideOf(text('asset'), text('amount'))
  if (typeof from === 'string') return from
  const to =
    text('toAsset') === '' ? null : sideOf(text('toAsset'), text('toAmount'))
  if (typeof to === 'string') return to
  const inEur = text('currency').toUpperCase() === 'EUR'
  const money = inEur ? parseMoneyCents(text('money')) : null
  if (inEur && money === null) return 'Montant illisible'
  return {
    operation,
    from,
    to,
    eurCents: money === null ? null : Math.abs(money),
  }
}

type Move = Pick<
  ParsedMovement,
  'kind' | 'known' | 'asset' | 'quantity' | 'eurCents'
>

const abs = (units: bigint) => (units < 0n ? -units : units)

/** A line with two sides: a purchase, a sale, or a coin for another. */
function exchanged({ from, eurCents }: Line, into: Side): Move[] {
  const paid = FIAT_TICKERS.has(from.asset)
  const cashed = FIAT_TICKERS.has(into.asset)
  const move = (
    kind: CryptoMovementKind,
    asset: string,
    quantity: bigint,
  ): Move => ({
    kind,
    known: true,
    asset,
    quantity: formatQuantity(quantity),
    eurCents: kind === 'convert' ? null : eurCents,
  })
  if (paid && cashed) return []
  if (paid) return [move('buy', into.asset, abs(into.quantity))]
  if (cashed) return [move('sell', from.asset, -abs(from.quantity))]
  return [
    move('convert', from.asset, -abs(from.quantity)),
    move('convert', into.asset, abs(into.quantity)),
  ]
}

function movesOf(line: Line): Move[] {
  if (line.to) return exchanged(line, line.to)
  // Sent to or received from a friend: the sign says which.
  const transfer = line.from.quantity < 0n ? 'withdrawal' : 'deposit'
  const kind =
    line.operation === 'crypto_transfer' ? transfer : KINDS[line.operation]
  return [
    {
      kind: kind ?? 'other',
      known: kind !== undefined,
      asset: line.from.asset,
      quantity: formatQuantity(line.from.quantity),
      eurCents: FIAT_TICKERS.has(line.from.asset) ? null : line.eurCents,
    },
  ]
}

function movementsOf(
  { lineNumber, fields, occurredAt, issue }: DatedRecord,
  header: HeaderMatch,
): ParsedMovement[] {
  const line = readLine(fields, header)
  if (typeof line === 'string') {
    issue(line)
    return []
  }
  return movesOf(line).map((move) => ({
    lineNumber,
    occurredAt,
    wallet: null,
    operation: line.operation,
    ...move,
    sourceRef: null,
  }))
}

export function parseCryptoComCsv(text: string): CryptoParseResult {
  const { records, issues } = readRecords(text)
  const header = findCryptoComHeader(records)
  if (!header) throw new Error('Not a Crypto.com App export')
  const movements: ParsedMovement[] = []
  for (const record of datedRecords(records, header, issues))
    movements.push(...movementsOf(record, header))
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return { format: 'crypto_com_csv', movements, issues }
}
