import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'

/**
 * A demo user's starting point, before their data: the default categories,
 * and every module on, so the demo shows every page (ADR 0013 § 3, #980).
 * Runs as the user (`app.user_id` set).
 */
export async function seedDemoUserSettings(
  db: Parameters<typeof seedDefaultCategories>[0] &
    Parameters<typeof switchEveryModuleOn>[0],
  userId: string,
): Promise<void> {
  await seedDefaultCategories(db, userId)
  await switchEveryModuleOn(db)
}
