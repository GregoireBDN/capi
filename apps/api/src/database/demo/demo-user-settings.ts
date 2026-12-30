import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'
import type { DemoDb } from './demo-context'
import { seedDemoFeedback } from './demo-feedback'
import { seedDemoUsage } from './demo-usage'
import { seedDemoWords } from './demo-words'

/**
 * A demo user's starting point, before their data: the default categories,
 * every module on, so the demo shows every page (ADR 0013 § 3, #980), and
 * a tester's first days (#1523) and what they sent (#1685), a word taught to
 * the assistant (#1712).
 * Runs as the user (`app.user_id` set).
 */
export async function seedDemoUserSettings(
  db: DemoDb,
  userId: string,
  today: string,
): Promise<void> {
  await seedDefaultCategories(db, userId)
  await switchEveryModuleOn(db)
  await seedDemoUsage(db, userId, today)
  await seedDemoFeedback(db, today)
  await seedDemoWords(db)
}
