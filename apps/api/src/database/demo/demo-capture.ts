import { and, asc, eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addDays, parisToday } from '#/common/calendar'
import { setOwner } from '#/database/owner-scope'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  captureCardsTable,
  captureWaysTable,
  categoriesTable,
  transactionsTable,
} from '#/database/schema'
import type { CaptureSource, PendingDoubt } from '#/database/schema'

type DemoDb = PostgresJsDatabase<typeof schema>

interface DemoCapture {
  daysAgo: number
  amountCents: number
  merchant: string
  source: CaptureSource
  card?: string
  /** What a rule would have filed it in. */
  slug?: string
  /** A foreign capture: kept as typed, 0 € until confirmed. */
  foreign?: { amount: string; currency: string }
  /** Maybe declined (#1865). */
  doubt?: PendingDoubt
  /** Already out of « Paiements notés », but for its doubt. */
  filed?: boolean
}

const CAPTURES: DemoCapture[] = [
  {
    daysAgo: 24,
    amountCents: -1_650,
    merchant: 'Fleuriste Démo',
    source: 'apple_pay',
    card: 'Carte Démo',
    slug: 'gifts',
    doubt: 'not_at_bank',
    filed: true,
  },
  {
    daysAgo: 3,
    amountCents: -2_385,
    merchant: 'Monoprix',
    source: 'apple_pay',
    card: 'Carte Démo',
    slug: 'groceries',
  },
  {
    daysAgo: 2,
    amountCents: -420,
    merchant: 'Café du Coin',
    source: 'apple_pay',
    // A card never seen: « Paiements notés » asks its account (#1018).
    card: 'Visa Voyage',
  },
  {
    daysAgo: 2,
    amountCents: -2_490,
    merchant: 'Librairie Démo',
    source: 'apple_pay',
    card: 'Carte Démo',
    doubt: 'paid_again',
  },
  {
    daysAgo: 2,
    amountCents: -2_490,
    merchant: 'Librairie Démo',
    source: 'apple_pay',
    card: 'Carte Démo',
  },
  {
    daysAgo: 1,
    amountCents: -1_240,
    merchant: 'Boulangerie Démo',
    source: 'dictation',
  },
  {
    daysAgo: 1,
    amountCents: 0,
    merchant: 'Appli Démo',
    source: 'screenshot',
    foreign: { amount: '-18.990', currency: 'USD' },
  },
]

/**
 * Payments captured on the phone (#1017), waiting in « Paiements notés »: Apple
 * Pay groceries a rule already filed, a coffee, a dictated bakery and a
 * screenshot in dollars, a bookshop paid twice in a row and a florist absent
 * from the statement (both maybe declined, #1865), as `POST /api/capture` writes them. « Carte
 * Démo » is already placed on the checking account (#1018); « Visa
 * Voyage » is new, so its line asks which account it pays from.
 */
export async function seedDemoCaptures(
  db: DemoDb,
  userId: string,
  today: string = parisToday(),
): Promise<void> {
  await setOwner(db, userId)
  const category = async (slug: string | undefined) => {
    if (!slug) return null
    const [row] = await db
      .select({ id: categoriesTable.id })
      .from(categoriesTable)
      .where(
        and(eq(categoriesTable.userId, userId), eq(categoriesTable.slug, slug)),
      )
    return row?.id ?? null
  }
  // The default account of a capture: the oldest checking.
  const [account] = await db
    .select({ id: accountsTable.id })
    .from(accountsTable)
    .where(
      and(
        eq(accountsTable.userId, userId),
        eq(accountsTable.type, 'checking'),
        eq(accountsTable.balanceOnly, false),
      ),
    )
    .orderBy(asc(accountsTable.createdAt))
    .limit(1)
  if (!account) return
  const rows = []
  for (const [index, capture] of CAPTURES.entries()) {
    const categoryId = await category(capture.slug)
    const key = `demo-capture-${index}-${capture.daysAgo}`
    rows.push({
      accountId: account.id,
      bookingDate: addDays(today, -capture.daysAgo),
      amountCents: capture.amountCents,
      rawLabel: capture.merchant,
      merchant: capture.merchant,
      kind: 'expense' as const,
      categoryId,
      needsReview: categoryId === null,
      manual: true,
      dedupeHash: `manual:${key}`,
      captureSource: capture.source,
      toConfirm: !capture.filed,
      declinedDoubt: capture.doubt ?? null,
      captureKey: key,
      captureCard: capture.card ?? null,
      capturedAmount: capture.foreign?.amount ?? null,
      capturedCurrency: capture.foreign?.currency ?? null,
    })
  }
  await db.insert(transactionsTable).values(rows)
  await db
    .insert(captureCardsTable)
    .values({ userId, name: 'Carte Démo', accountId: account.id })
  // Apple Pay already noted a payment: its way is ticked (#1781).
  await db.insert(captureWaysTable).values({ userId, source: 'apple_pay' })
}
