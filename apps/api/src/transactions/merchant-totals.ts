import { desc, eq } from 'drizzle-orm'
import { foldForMatch } from '#/common/fold-for-match'
import { normalizeLabel } from '#/common/labels/label'
import { transactionLinesView, transactionsTable } from '#/database/schema'
import type { TransactionFiltersQueryDto } from './dto/transaction.dto'
import { type Executor, filters } from './transaction-filters'

export interface MerchantTotal {
  readonly name: string
  /** Signed cents, as `TransactionsService.summary` sums them. */
  readonly amountCents: number
  readonly count: number
  /** The one of its first operation read. */
  readonly categoryId: string | null
}

interface Paid {
  readonly merchant: string | null
  readonly rawLabel: string
}

/**
 * Where it was paid. « PAIEMENT CB 1811 PICARD CARTE 4242 » has no merchant:
 * its only word is read as a town (`common/labels/label.ts`), and it is the shop.
 */
function shopOf({ merchant, rawLabel }: Paid): string | null {
  if (merchant?.trim()) return merchant
  const { operationType, city } = normalizeLabel(rawLabel, 0)
  return operationType === 'card_payment' && city ? inWords(city) : null
}

/** « LE MANS » as « Le Mans ». */
const inWords = (capitals: string) =>
  capitals.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (l) => l.toUpperCase())

/**
 * The shops the operations matching the filters were made at, in no order. A
 * merchant is under the user's key, so Postgres cannot group by it: the lines
 * are read and added up here. Operations at no shop are left out.
 */
export async function merchantTotals(
  executor: Executor,
  query: TransactionFiltersQueryDto,
): Promise<MerchantTotal[]> {
  const lines = transactionLinesView
  const rows = await executor
    .select({
      merchant: transactionsTable.merchant,
      rawLabel: transactionsTable.rawLabel,
      amountCents: lines.amountCents,
      categoryId: lines.categoryId,
    })
    .from(lines)
    .innerJoin(transactionsTable, eq(transactionsTable.id, lines.id))
    .where(await filters(query, lines, executor))
  const totals = new Map<string, MerchantTotal>()
  for (const { amountCents, categoryId, ...paid } of rows) {
    const shop = shopOf(paid)
    if (!shop) continue
    const key = foldForMatch(shop)
    const total = totals.get(key) ?? {
      name: shop,
      amountCents: 0,
      count: 0,
      categoryId,
    }
    totals.set(key, {
      ...total,
      amountCents: total.amountCents + (amountCents ?? 0),
      count: total.count + 1,
    })
  }
  return [...totals.values()]
}

/** More rows than anyone has shops: the older ones are not worth reading. */
const RECENT_ROWS = 4000

/**
 * Every shop of the latest operations, once each, the latest first; with
 * `spentOnly`, not who paid the user, nor the moves between their accounts.
 */
export async function recentMerchants(
  executor: Executor,
  { spentOnly = false }: { spentOnly?: boolean } = {},
): Promise<string[]> {
  const rows = await executor
    .select({
      kind: transactionsTable.kind,
      merchant: transactionsTable.merchant,
      rawLabel: transactionsTable.rawLabel,
    })
    .from(transactionsTable)
    .orderBy(desc(transactionsTable.bookingDate))
    .limit(RECENT_ROWS)
  const names = new Map<string, string>()
  for (const { kind, ...paid } of rows) {
    if (spentOnly && kind !== 'expense') continue
    const shop = shopOf(paid) ?? ''
    const key = foldForMatch(shop)
    if (key && !names.has(key)) names.set(key, shop)
  }
  return [...names.values()]
}
