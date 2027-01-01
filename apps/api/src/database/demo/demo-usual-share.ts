import { eq, inArray } from 'drizzle-orm'
import { categoriesTable, contactsTable } from '#/database/schema'
import { addDays, parisToday } from '#/common/calendar'
import { CategorySharesService, LinkedService } from '#/owed'
import { monthStart } from './demo-calendar'
import type { DemoDb } from './demo-context'

/**
 * Camille's part of each category, « 60-40 » last: what the next one starts
 * at.
 */
const PARTS = [
  { slug: 'energy', bps: 5_000 },
  { slug: 'groceries', bps: 4_000 },
] as const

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
  const shares = new CategorySharesService(database, linked)
  const categories = await db
    .select({ id: categoriesTable.id, slug: categoriesTable.slug })
    .from(categoriesTable)
    .where(
      inArray(
        categoriesTable.slug,
        PARTS.map(({ slug }) => slug),
      ),
    )
  for (const { slug, bps } of PARTS) {
    const category = categories.find((one) => one.slug === slug)
    if (!category) continue
    await shares.share(category.id, {
      parts: [{ contactId: camille.id, bps }],
      from: monthStart(addDays(parisToday(), -DAYS_SHARED)),
    })
  }
}
