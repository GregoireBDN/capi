import { eq } from 'drizzle-orm'
import { AccountsService } from '#/accounts'
import { addDays, parisToday } from '#/common/calendar'
import { setOwner } from '#/database/owner-scope'
import { categoriesTable } from '#/database/schema'
import { recurringShareHooks } from '#/owed'
import { RecurringService } from '#/recurring'
import type { DemoDb } from './demo-context'

/** What the second account pays, the days until its next charge. */
const PLANS = [
  { name: 'Deezer', amountCents: 1_199, days: 9 },
  { name: 'Strava', amountCents: 799, days: 16 },
] as const

/**
 * A second bank account paying two subscriptions added by hand, so that
 * Abonnements shows which account pays what (#1972). Through the app's own
 * services.
 */
export async function seedSecondAccount(
  db: DemoDb,
  userId: string,
  today: string = parisToday(),
): Promise<void> {
  await setOwner(db, userId)
  const database = { db } as never
  const account = await new AccountsService(database).create({
    name: 'Compte perso',
    type: 'checking',
    institution: 'BoursoBank',
  })
  const [leisure] = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, 'leisure'))
  const recurring = new RecurringService(database, recurringShareHooks)
  for (const { name, amountCents, days } of PLANS) {
    await recurring.create(
      {
        name,
        amountCents,
        accountId: account.id,
        categoryId: leisure.id,
        cadence: 'monthly',
        startsOn: addDays(today, days),
      },
      today,
    )
  }
}
