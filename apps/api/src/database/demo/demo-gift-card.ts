import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { AccountsService } from '#/accounts'
import { addDays, parisToday } from '#/common/calendar'
import { setOwner } from '#/database/owner-scope'
import type * as schema from '#/database/schema'
import { categoriesTable, transactionsTable } from '#/database/schema'
import { seedAssistantJournal } from './demo-assistant'
import { seedDemoCaptures } from './demo-capture'
import { seedDemoBankConnection } from './demo-connected-bank'
import { seedSecondAccount } from './demo-second-account'
import { seedUsualShare } from './demo-usual-share'

type DemoDb = PostgresJsDatabase<typeof schema>

/**
 * A gift card (#941): 200 € received 20 days ago, two purchases on it, its
 * last day three months away. Created through the app's own service, so its
 * credit is the one a user gets.
 */
export async function seedDemoGiftCard(
  db: DemoDb,
  userId: string,
  today: string = parisToday(),
): Promise<void> {
  await setOwner(db, userId)
  const accounts = new AccountsService({ db } as never)
  const card = await accounts.create({
    name: 'Carte cadeau Noël',
    type: 'gift_card',
    institution: 'Cadeaux Démo',
    balanceCents: 20_000,
    expiresOn: addDays(today, 90),
  })
  const received = addDays(today, -20)
  // Its credit, a few days back like a card received at Christmas.
  await db
    .update(transactionsTable)
    .set({ bookingDate: received })
    .where(eq(transactionsTable.accountId, card.id))
  const category = async (slug: string) => {
    const [row] = await db
      .select({ id: categoriesTable.id })
      .from(categoriesTable)
      .where(eq(categoriesTable.slug, slug))
    return row?.id ?? null
  }
  const purchase = async ([daysAgo, amountCents, label, slug]: [
    number,
    number,
    string,
    string,
  ]) => ({
    accountId: card.id,
    bookingDate: addDays(today, -daysAgo),
    amountCents,
    rawLabel: label,
    kind: 'expense' as const,
    categoryId: await category(slug),
    manual: true,
    dedupeHash: `manual:demo-gift-card-${daysAgo}`,
  })
  await db
    .insert(transactionsTable)
    .values([
      await purchase([12, -5_490, 'Librairie', 'leisure']),
      await purchase([4, -2_510, 'Restaurant', 'restaurants_cafes']),
    ])
}

/**
 * The owner's last demo rows: what « Claude sur Mac » wrote (#1058) and a
 * gift card being spent (#941), payments captured on the phone (#1017),
 * Camille's usual share (#1879), a connected bank (#1314) and a second
 * account paying two subscriptions (#1972).
 */
export async function seedOwnerExtras(
  db: DemoDb,
  userId: string,
): Promise<void> {
  await seedAssistantJournal(db, userId)
  await seedDemoGiftCard(db, userId)
  await seedDemoCaptures(db, userId)
  await seedUsualShare(db)
  await seedDemoBankConnection(db, userId)
  await seedSecondAccount(db, userId)
}
