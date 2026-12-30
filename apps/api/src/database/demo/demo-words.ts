import { eq } from 'drizzle-orm'
import { assistantWordsTable, categoriesTable } from '#/database/schema'
import type { DemoDb } from './demo-context'

/** « Le toubib » is « Santé » (#1712): one word already taught to Capi. */
export async function seedDemoWords(db: DemoDb): Promise<void> {
  const [health] = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, 'health'))
  if (!health) return
  await db
    .insert(assistantWordsTable)
    .values({ word: 'le toubib', categoryId: health.id })
}
