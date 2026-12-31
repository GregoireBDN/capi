import type { UsageBlockage } from '@capi/shared/usage'
import {
  accountsTable,
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
  usersTable,
} from '#/database/schema'
import { addDays, parisToday, toEpochDay } from '#/common/calendar'
import { setOwner } from '#/database/owner-scope'
import { acceptedTerms } from '#/user/user.schema'
import type { DemoDb } from './demo-context'
import { seedDemoInvitation } from './demo-invitation'

/** An invented tester: who they are to the admin site, and nothing else. */
interface DemoTester {
  name: string
  /** Days ago they were invited, and made their account. */
  joined: number
  /** Days ago their first account was added, if ever. */
  figures?: number
  refused?: true
  /** Minutes per day, by how many days ago. */
  minutes: Readonly<Record<number, number>>
  stop?: UsageBlockage & { ago: number; times: number }
}

const FILE_UNKNOWN = {
  block: 'statement_refused',
  screen: 'statements',
  cause: 'format_unknown',
} as const

/** Every state the admin site has to show (#1683). */
const TESTERS: readonly DemoTester[] = [
  {
    name: 'Camille',
    joined: 20,
    figures: 20,
    minutes: { 20: 9, 16: 4, 12: 7, 9: 6, 5: 5, 1: 8, 0: 3 },
  },
  {
    name: 'Noa',
    joined: 16,
    minutes: { 16: 6, 3: 5 },
    stop: { ...FILE_UNKNOWN, ago: 3, times: 3 },
  },
  {
    name: 'Sacha',
    joined: 18,
    figures: 18,
    minutes: { 18: 12, 13: 3, 9: 5, 4: 6, 1: 5 },
    stop: { ...FILE_UNKNOWN, cause: 'pdf_scanned', ago: 9, times: 1 },
  },
  {
    name: 'Lou',
    joined: 9,
    minutes: { 9: 2 },
    stop: {
      block: 'welcome_left',
      screen: 'welcome',
      cause: 'at_bank',
      ago: 9,
      times: 1,
    },
  },
  { name: 'Eden', joined: 16, figures: 16, minutes: { 16: 8, 11: 5 } },
  { name: 'Charlie', joined: 6, figures: 6, minutes: { 6: 11, 4: 4, 2: 3 } },
  {
    name: 'Robin',
    joined: 5,
    figures: 5,
    minutes: { 5: 14, 1: 4 },
    stop: {
      block: 'sign_in_failed',
      screen: 'sign_in',
      cause: 'password_wrong',
      ago: 1,
      times: 2,
    },
  },
  {
    name: 'Maxime',
    joined: 1,
    minutes: { 1: 6 },
    stop: { ...FILE_UNKNOWN, ago: 1, times: 1 },
  },
  { name: 'Ange', joined: 12, figures: 11, refused: true, minutes: {} },
]

const COUNTS = [
  ['screen', 'home', 8],
  ['screen', 'operations', 6],
  ['screen', 'statements', 5],
  ['screen', 'budget', 4],
  ['screen', 'subscriptions', 3],
  ['screen', 'wealth', 2],
  ['screen', 'owed', 1],
  ['screen', 'settings', 4],
  ['gesture', 'statement_added', 4],
  ['gesture', 'operation_changed', 4],
  ['gesture', 'expense_noted', 3],
  ['gesture', 'budget_set', 2],
] as const

const at = (day: string) => new Date(`${day}T09:00:00.000Z`)

/** The Monday a week ago, so a Monday morning still shows figures. */
const lastMonday = (today: string) =>
  addDays(today, -((toEpochDay(today) + 3) % 7) - 7)

/**
 * Invented testers (#1683): accounts nobody can sign in to, with an empty
 * bank account for those who « put their figures in ». No amount, no label.
 */
async function seedDemoTesters(db: DemoDb, today: string): Promise<void> {
  for (const [i, tester] of TESTERS.entries())
    await seedTester(db, today, {
      ...tester,
      email: `testeur${i + 1}@finances.test`,
    })
  const week = lastMonday(today)
  await db.insert(usageCountsTable).values(
    COUNTS.map(([kind, name, people]) => ({
      week,
      kind,
      name,
      platform: 'app' as const,
      people,
    })),
  )
}

async function seedTester(
  db: DemoDb,
  today: string,
  tester: DemoTester & { email: string },
): Promise<void> {
  const joined = at(addDays(today, -tester.joined))
  const [{ userId }] = await db
    .insert(usersTable)
    .values({
      ...acceptedTerms(joined),
      email: tester.email,
      name: tester.name,
      createdAt: joined,
      testerSince: joined,
      lastSignInAt: at(
        addDays(
          today,
          -Math.min(tester.joined, ...Object.keys(tester.minutes).map(Number)),
        ),
      ),
      usageRefusedAt: tester.refused ? joined : null,
    })
    .returning({ userId: usersTable.id })
  if (tester.figures !== undefined) {
    await setOwner(db, userId)
    await db.insert(accountsTable).values({
      name: 'Compte courant',
      type: 'checking',
      createdAt: at(addDays(today, -tester.figures)),
    })
  }
  const days = Object.entries(tester.minutes)
  if (days.length > 0)
    await db.insert(usageDaysTable).values(
      days.map(([ago, minutes]) => ({
        userId,
        day: addDays(today, -Number(ago)),
        platform: 'app' as const,
        seconds: minutes * 60,
      })),
    )
  if (tester.stop) {
    const { ago, ...stop } = tester.stop
    await db
      .insert(usageBlocksTable)
      .values({ ...stop, userId, day: addDays(today, -ago) })
  }
}

/** Who the admin site shows: the invitations, then the testers. */
export async function seedDemoPeople(
  db: DemoDb,
  adminId: string,
): Promise<void> {
  await seedDemoInvitation(db, adminId)
  await seedDemoTesters(db, parisToday())
}
