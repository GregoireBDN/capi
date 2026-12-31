import { eq } from 'drizzle-orm'
import { usersTable } from '#/database/schema'
import { seedDemoAnnouncements } from './demo-announcements'
import {
  DEMO_ADMIN_EMAIL,
  DEMO_EMAIL,
  DEMO_FRIEND,
  generateDemoData,
  seedDemoLink,
  seedDemoPeople,
  seedDemoSharedBudget,
} from './demo-data'
import type { DemoDb, DemoResult } from './demo-data'
import { seedOwnerExtras } from './demo-gift-card'

/**
 * Every account of the demo and what they share, in the order each part
 * needs the ones before it; the owner's figures are answered.
 */
export async function seedDemoAccounts(
  tx: DemoDb,
  databaseName: string,
): Promise<DemoResult> {
  const main = await generateDemoData(tx)
  // A second user (#559): staging shows that neither sees the other.
  await generateDemoData(tx, { user: DEMO_FRIEND })
  // A pending invitation (#546) from the admin account (#704):
  // previews send no email. And invented testers (#1683).
  const [admin] = await tx
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, DEMO_ADMIN_EMAIL))
  await seedDemoPeople(tx, admin.id)
  const [owner] = await tx
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, DEMO_EMAIL))
  // The owner's « Alex » linked to the friend's account (#561).
  const [friend] = await tx
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, DEMO_FRIEND.email))
  await seedDemoLink(tx, owner.id, friend.id)
  // A budget the two share (#562), the journal (#1058), a gift card (#941).
  await seedDemoSharedBudget(tx, owner.id, friend.id)
  // The admin's messages (#1850): the friend is shown one at an opening,
  // and so is the owner on a preview, which signs in nobody else.
  const onPreview = databaseName.includes('_preview')
  await seedDemoAnnouncements(
    tx,
    onPreview ? [friend.id, owner.id] : [friend.id],
  )
  await seedOwnerExtras(tx, owner.id)
  return main
}
