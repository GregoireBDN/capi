import { eq, inArray } from 'drizzle-orm'
import { categoriesTable, contactsTable } from '#/database/schema'
import { addDays, parisToday } from '#/common/calendar'
import { CategorySharesService, ContactsService, LinkedService } from '#/owed'
import { monthStart } from './demo-calendar'
import type { DemoDb } from './demo-context'

/** Camille's usual part: « 60-40 ». */
const USUAL_BPS = 4_000

/** Never a month that has just begun: a few expenses are shared already. */
const DAYS_SHARED = 14

/**
 * « Partage habituel » (#1879): 60-40 with Camille on every grocery since
 * the start of the month; the energy half and half.
 */
export async function seedUsualShare(db: DemoDb): Promise<void> {
  const database = { db } as never
  const linked = new LinkedService(database)
  const [camille] = await db
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(eq(contactsTable.name, 'Camille'))
  if (!camille) return
  await new ContactsService(database, linked).updateContact(camille.id, {
    usualShareBps: USUAL_BPS,
  })
  const shares = new CategorySharesService(database, linked)
  const categories = await db
    .select({ id: categoriesTable.id, slug: categoriesTable.slug })
    .from(categoriesTable)
    .where(inArray(categoriesTable.slug, ['groceries', 'energy']))
  for (const { id, slug } of categories) {
    await shares.share(id, {
      parts: [
        { contactId: camille.id, bps: slug === 'groceries' ? null : 5_000 },
      ],
      from: monthStart(addDays(parisToday(), -DAYS_SHARED)),
    })
  }
}
