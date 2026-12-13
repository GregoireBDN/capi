import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import {
  computeHoldings,
  formatQuantity,
  knownAsset,
  parseQuantity,
} from '#/crypto'
import {
  accountsTable,
  cryptoHoldingsTable,
  cryptoImportsTable,
  cryptoMovementsTable,
} from '#/database/schema'
import { dayIn } from './demo-calendar'
import type { DemoAccounts, DemoContext } from './demo-context'

/**
 * Crypto (#296, #373): the euros sent to Binance buy BTC and ETH there;
 * every fourth month the coins go to the Ledger (a manual account whose
 * lines record what arrived), each arrival linked to its withdrawal so its
 * cost follows. Last month the Ledger sent BTC back to Binance, sold there
 * (a realised gain, the euros waiting), and 0,01 BTC arrived on it from
 * elsewhere (« À préciser »). Prices are manual (no price API).
 */

type MovementRow = typeof cryptoMovementsTable.$inferInsert
type Kind = MovementRow['kind']
/** A movement's kind, operation and asset. */
type What = [Kind, string, string]

interface ExchangeMovement {
  id: string
  occurredAt: Date
  kind: Kind
  asset: string
  quantity: string
  eurCents: number | null
}

/** Coins sent from Binance to the Ledger. */
interface Sent {
  at: string
  asset: string
  quantity: number
}

/** The links of the cost basis (`CryptoCostBasisService.writeLink`). */
type WriteLink = (outId: string, inId: string) => Promise<unknown>

export interface CryptoRun {
  movements: ExchangeMovement[]
  ledgerRows: MovementRow[]
  holdings: number
}

/** Quantities in units of 10^-4, written as exact decimal strings. */
function units(n: number): string {
  return `${n < 0 ? '-' : ''}${Math.floor(Math.abs(n) / 10_000)}.${String(Math.abs(n) % 10_000).padStart(4, '0')}`
}

/** The exchange's import, the Ledger's arrivals, their links and holdings. */
export async function seedCryptoMovements(
  ctx: DemoContext,
  accounts: DemoAccounts,
  writeLink: WriteLink,
): Promise<CryptoRun> {
  const exchange = await seedExchange(ctx, accounts)
  const ledger = await seedLedger(ctx, accounts, exchange)
  // Each arrival is the coins of its withdrawal; the departure is the
  // deposit on Binance.
  const { movements } = exchange
  const withdrawalRows = movements.filter((row) => row.kind === 'withdrawal')
  for (const [i, row] of withdrawalRows.entries()) {
    await writeLink(row.id, ledger.observed[i].id)
  }
  const departure = ledger.observed.find((row) => row.kind === 'observed_out')
  const deposit = movements.find(
    (row) => row.kind === 'deposit' && row.asset === 'BTC',
  )
  if (departure && deposit) await writeLink(departure.id, deposit.id)
  const holdings = await seedHoldings(ctx, accounts, {
    movements,
    ledgerRows: ledger.rows,
  })
  return { movements, ledgerRows: ledger.rows, holdings }
}

async function seedExchange(ctx: DemoContext, accounts: DemoAccounts) {
  const [cryptoImport] = await ctx.db
    .insert(cryptoImportsTable)
    .values({
      accountId: accounts.exchange.id,
      format: 'binance_csv',
      fileName: 'demo-binance.csv',
      fileHash: createHash('sha256').update('demo-binance').digest('hex'),
      committedAt: new Date(`${ctx.dataUntil}T09:00:00Z`),
    })
    .returning({ id: cryptoImportsTable.id })
  const movementRows: MovementRow[] = []
  const move = (at: string, [kind, operation, asset]: What, quantity: string) =>
    movementRows.push({
      accountId: accounts.exchange.id,
      importId: cryptoImport.id,
      occurredAt: new Date(at),
      wallet: 'Spot',
      operation,
      kind,
      asset,
      quantity,
      eurCents: null,
      dedupeHash: createHash('sha256')
        .update(`demo-binance-${movementRows.length}`)
        .digest('hex'),
    })
  const sent = monthlyBuys(ctx, move)
  const sold = sellBack(ctx, { sent, move })
  const movements: ExchangeMovement[] = await ctx.db
    .insert(cryptoMovementsTable)
    .values(movementRows)
    .returning({
      id: cryptoMovementsTable.id,
      occurredAt: cryptoMovementsTable.occurredAt,
      kind: cryptoMovementsTable.kind,
      asset: cryptoMovementsTable.asset,
      quantity: cryptoMovementsTable.quantity,
      eurCents: cryptoMovementsTable.eurCents,
    })
  return { movements, sent, ...sold }
}

type Move = (at: string, what: What, quantity: string) => unknown

/** Each month's deposit and buys; every fourth month, the coins sent away. */
function monthlyBuys(ctx: DemoContext, move: Move): Sent[] {
  let btcSince = 0
  let ethSince = 0
  const sent: Sent[] = []
  for (const [index, month] of ctx.monthList.entries()) {
    const day = dayIn(month, 5)
    if (day > ctx.dataUntil) break
    move(`${day}T09:00:00Z`, ['deposit', 'Deposit', 'EUR'], units(3_000_000))
    move(`${day}T09:05:00Z`, ['buy', 'Buy', 'EUR'], units(-2_000_000))
    move(`${day}T09:05:00Z`, ['buy', 'Buy', 'BTC'], units(28 + (index % 3)))
    move(`${day}T09:06:00Z`, ['buy', 'Buy', 'EUR'], units(-1_000_000))
    move(
      `${day}T09:06:00Z`,
      ['buy', 'Buy', 'ETH'],
      units(350 + 10 * (index % 4)),
    )
    btcSince += 28 + (index % 3)
    ethSince += 350 + 10 * (index % 4)
    const withdrawal = dayIn(month, 20)
    if (index % 4 === 3 && withdrawal <= ctx.dataUntil) {
      const btcAt = `${withdrawal}T16:00:00Z`
      const ethAt = `${withdrawal}T16:30:00Z`
      move(btcAt, ['withdrawal', 'Withdraw', 'BTC'], units(-btcSince))
      move(ethAt, ['withdrawal', 'Withdraw', 'ETH'], units(-ethSince))
      sent.push({ at: btcAt, asset: 'BTC', quantity: btcSince })
      sent.push({ at: ethAt, asset: 'ETH', quantity: ethSince })
      btcSince = 0
      ethSince = 0
    }
  }
  return sent
}

/** The Ledger sends 0,005 BTC back to Binance, sold there for euros. */
function sellBack(
  ctx: DemoContext,
  { sent, move }: { sent: Sent[]; move: Move },
): { back: number; backDay: string } {
  const backDay = addDays(ctx.dataUntil, -12)
  const ledgerBtc = sent
    .filter((s) => s.asset === 'BTC' && s.at < `${backDay}T00:00:00Z`)
    .reduce((sum, s) => sum + s.quantity, 0)
  const back = ledgerBtc >= 50 ? 50 : 0
  if (back > 0) {
    const soldAt = `${addDays(backDay, 1)}T10:00:00Z`
    move(`${backDay}T11:00:00Z`, ['deposit', 'Deposit', 'BTC'], units(back))
    move(soldAt, ['sell', 'Transaction Sold', 'BTC'], units(-back))
    move(soldAt, ['sell', 'Transaction Revenue', 'EUR'], units(4_150_000))
  }
  return { back, backDay }
}

/**
 * The Ledger's arrivals, as its line edits record them (#373): first read
 * empty on the first day, then each withdrawal seen two hours later.
 */
async function seedLedger(
  ctx: DemoContext,
  accounts: DemoAccounts,
  exchange: { sent: Sent[]; back: number; backDay: string },
) {
  let observedAt = new Date(`${dayIn(ctx.monthList[0], 1)}T08:00:00Z`)
  const rows: MovementRow[] = []
  const observe = (at: Date, asset: string, quantity: number) => {
    const known = knownAsset(asset)!
    rows.push({
      accountId: accounts.crypto.id,
      occurredAt: at,
      observedSince: observedAt,
      operation: 'manual_edit',
      kind: quantity > 0 ? 'observed_in' : 'observed_out',
      asset: known.symbol,
      assetId: known.assetId,
      quantity: units(quantity),
      dedupeHash: `observed:demo-${rows.length}`,
    })
    observedAt = at
  }
  for (const s of exchange.sent) {
    observe(new Date(Date.parse(s.at) + 2 * 3_600_000), s.asset, s.quantity)
  }
  if (exchange.back > 0) {
    observe(new Date(`${exchange.backDay}T12:00:00Z`), 'BTC', -exchange.back)
  }
  // 0,01 BTC from a wallet the app does not follow: its cost to give.
  const giftAt = new Date(`${addDays(ctx.dataUntil, -5)}T18:00:00Z`)
  if (giftAt > observedAt) observe(giftAt, 'BTC', 100)
  const observed = await ctx.db
    .insert(cryptoMovementsTable)
    .values(rows)
    .returning({
      id: cryptoMovementsTable.id,
      occurredAt: cryptoMovementsTable.occurredAt,
      kind: cryptoMovementsTable.kind,
      asset: cryptoMovementsTable.asset,
    })
  await ctx.db
    .update(accountsTable)
    .set({ cryptoObservedAt: observedAt })
    .where(eq(accountsTable.id, accounts.crypto.id))
  return { rows, observed }
}

/** What the Ledger and Binance hold now. Returns the Ledger's line count. */
async function seedHoldings(
  ctx: DemoContext,
  accounts: DemoAccounts,
  run: { movements: ExchangeMovement[]; ledgerRows: MovementRow[] },
): Promise<number> {
  const exchangeHoldings = computeHoldings(
    run.movements.map((row) => ({
      ...row,
      occurredAt: row.occurredAt.toISOString(),
    })),
    knownAsset,
  )
  const ledger = new Map<string, bigint>()
  for (const row of run.ledgerRows) {
    ledger.set(
      row.assetId!,
      (ledger.get(row.assetId!) ?? 0n) + parseQuantity(row.quantity as string)!,
    )
  }
  const holdings = [knownAsset('BTC')!, knownAsset('ETH')!]
    .filter((asset) => (ledger.get(asset.assetId) ?? 0n) > 0n)
    .map((asset) => ({
      assetId: asset.assetId,
      symbol: asset.symbol,
      name: asset.name,
      quantity: formatQuantity(ledger.get(asset.assetId)!),
    }))
  await ctx.db.insert(cryptoHoldingsTable).values([
    ...holdings.map((h) => ({
      ...h,
      accountId: accounts.crypto.id,
      location: 'Ledger Nano',
      origin: 'manual' as const,
    })),
    ...exchangeHoldings
      .filter((h) => h.status === 'ok')
      .map((h) => ({
        accountId: accounts.exchange.id,
        assetId: h.assetId!,
        symbol: h.symbol,
        name: h.name ?? h.symbol,
        quantity: h.quantity,
        location: '',
        investedCents: h.investedCents,
        origin: 'import' as const,
      })),
  ])
  return holdings.length
}
