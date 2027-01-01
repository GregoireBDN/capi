import { eq, inArray, isNotNull } from 'drizzle-orm'
import { addDays, parisToday } from '#/common/calendar'
import {
  announcementPeopleTable,
  announcementsTable,
  announcementViewsTable,
  captureWaysTable,
  usersTable,
} from '#/database/schema'
import type { DemoDb } from './demo-context'
import { DEMO_EMAIL } from './demo-constants'
import { DEMO_FEEDBACK_PICTURE } from './demo-feedback-picture'

/** The four, with whom each names and how many of them saw it. */
function demoMessages(
  today: string,
  testers: readonly string[],
  shownTo: readonly string[],
) {
  const day = (ago: number) => addDays(today, -ago)
  const sent = (ago: number) => new Date(`${day(ago)}T09:00:00.000Z`)

  const messages = [
    {
      message: {
        kind: 'app' as const,
        repeat: 'once' as const,
        startsOn: day(20),
        endsOn: day(14),
        createdAt: sent(20),
      },
      people: testers.slice(0, 6),
      seen: 5,
    },
    {
      message: {
        kind: 'text' as const,
        title: 'Les notifications sont là',
        body: 'Choisis ce que Capi te signale.',
        page: 'notifications' as const,
        repeat: 'once' as const,
        startsOn: day(2),
        endsOn: day(-4),
        createdAt: sent(2),
      },
      people: [...testers.slice(0, 7), ...shownTo],
      seen: 4,
    },
    {
      message: {
        kind: 'code' as const,
        repeat: 'daily' as const,
        startsOn: day(1),
        endsOn: day(-5),
        createdAt: sent(1),
      },
      people: [...testers.slice(3, 8), ...shownTo],
      seen: 2,
    },
    {
      message: {
        kind: 'text' as const,
        title: 'Ton budget change de tête',
        page: 'budget' as const,
        image: DEMO_FEEDBACK_PICTURE,
        imageWidth: 240,
        imageHeight: 420,
        repeat: 'once' as const,
        startsOn: day(-5),
        endsOn: day(-11),
        createdAt: sent(0),
      },
      people: testers.slice(0, 4),
      seen: 0,
    },
  ]
  return { sent, messages }
}

/**
 * The admin's messages (#1850), one of each state, to the invented testers.
 * The two of today also name `shownTo`, who are shown one at each opening:
 * the demo friend, and the demo owner on a preview only, since the browser
 * tests open their first page.
 */
export async function seedDemoAnnouncements(
  db: DemoDb,
  shownTo: readonly string[],
  today = parisToday(),
): Promise<void> {
  const users = await db
    .select({ id: usersTable.id, email: usersTable.email })
    .from(usersTable)
    .where(isNotNull(usersTable.testerSince))
    .orderBy(usersTable.createdAt, usersTable.email)
  const testers = users
    .filter(({ email }) => email !== DEMO_EMAIL)
    .map(({ id }) => id)
    .filter((id) => !shownTo.includes(id))
  const { sent, messages } = demoMessages(today, testers, shownTo)
  const audience = 'picked' as const
  for (const { message, people, seen } of messages) {
    const [{ announcementId }] = await db
      .insert(announcementsTable)
      .values({ ...message, audience })
      .returning({ announcementId: announcementsTable.id })
    await db
      .insert(announcementPeopleTable)
      .values(people.map((userId) => ({ announcementId, userId, audience })))
    if (seen === 0) continue
    await db.insert(announcementViewsTable).values(
      people.slice(0, seen).map((userId) => ({
        announcementId,
        userId,
        lastShownOn: message.startsOn,
      })),
    )
  }
  // Half of them came by the phone app at least once.
  await db
    .update(usersTable)
    .set({ appOpenedAt: sent(10) })
    .where(inArray(usersTable.id, testers.slice(0, 5)))
}

/**
 * On a preview « Quand je paie » is still to set up, for an account of a
 * month: « Saisie automatique » (#1866) comes after the messages above.
 */
export async function leaveCaptureToOffer(
  db: DemoDb,
  userId: string,
  today = parisToday(),
): Promise<void> {
  await db.delete(captureWaysTable).where(eq(captureWaysTable.userId, userId))
  await db
    .update(usersTable)
    .set({ createdAt: new Date(`${addDays(today, -30)}T09:00:00.000Z`) })
    .where(eq(usersTable.id, userId))
}
