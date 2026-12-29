import { eq } from 'drizzle-orm'
import { usageBlocksTable, usageDaysTable, usersTable } from '#/database/schema'
import { addDays } from '#/common/calendar'
import type { DemoDb } from './demo-context'

/** Days ago, and the minutes Capi was open that day on each platform. */
const DAYS = [
  { ago: 9, platform: 'app', minutes: 14 },
  { ago: 8, platform: 'app', minutes: 5 },
  { ago: 8, platform: 'web_computer', minutes: 11 },
  { ago: 5, platform: 'app', minutes: 7 },
  { ago: 2, platform: 'web_phone', minutes: 3 },
  { ago: 1, platform: 'app', minutes: 6 },
] as const

/**
 * The demo users are testers (#1523), so a preview shows the counters'
 * sentence and « Refuser » in Réglages › Confidentialité: ten days of use
 * and two blockages, as the apps would have counted them.
 */
export async function seedDemoUsage(
  db: DemoDb,
  userId: string,
  today: string,
): Promise<void> {
  const since = addDays(today, -DAYS[0].ago)
  await db
    .update(usersTable)
    .set({ testerSince: new Date(`${since}T09:00:00.000Z`) })
    .where(eq(usersTable.id, userId))
  await db.insert(usageDaysTable).values(
    DAYS.map(({ ago, platform, minutes }) => ({
      userId,
      day: addDays(today, -ago),
      platform,
      seconds: minutes * 60,
    })),
  )
  await db.insert(usageBlocksTable).values([
    {
      userId,
      day: since,
      block: 'statement_refused',
      screen: 'statements',
      cause: 'format_unknown',
      times: 2,
    },
    {
      userId,
      day: addDays(today, -2),
      block: 'page_failed',
      screen: 'forecast',
      cause: 'no_answer',
      times: 1,
    },
  ])
}
