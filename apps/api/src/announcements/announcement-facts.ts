import { and, eq, isNull, sql, type SQL } from 'drizzle-orm'
import {
  AWAY_AFTER_DAYS,
  type AnnouncementFacts,
} from '@capi/shared/announcements'
import { addDays, parisToday } from '#/common/calendar'
import type { DatabaseService } from '#/database/database.service'
import {
  refreshTokensTable,
  userKeysTable,
  usersTable,
} from '#/database/schema'

/** One account, as a message looks at it. */
export interface KnownPerson extends AnnouncementFacts {
  id: string
  name: string
  joinedOn: string
}

/**
 * The accounts a message can be for (active, neither the admin's nor the
 * example's) and what is looked at of each (#1850): a tester or not, a
 * « Code anti-oubli » or not, the phone app or not, here lately or not.
 * Read from the account itself, never from the testers' counters, which one
 * may refuse, nor from anything of their money.
 */
export async function knownPeople(
  db: DatabaseService['db'],
  now: Date,
  only?: SQL,
): Promise<KnownPerson[]> {
  const awaySince = addDays(parisToday(now), -AWAY_AFTER_DAYS)
  const rows = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      tester: sql<boolean>`${usersTable.testerSince} is not null`,
      hasCode: sql<boolean>`${userKeysTable.recoveryConfirmedAt} is not null`,
      hasApp: sql<boolean>`${usersTable.appOpenedAt} is not null`,
      createdAt: usersTable.createdAt,
      // A session is renewed at each visit; it goes once it has expired.
      lastHere: sql<Date>`greatest(
        ${usersTable.lastSignInAt},
        ${usersTable.createdAt},
        (select max(${refreshTokensTable.createdAt}) from ${refreshTokensTable} where ${refreshTokensTable.userId} = ${usersTable.id})
      )`.mapWith(usersTable.createdAt),
    })
    .from(usersTable)
    .leftJoin(userKeysTable, eq(userKeysTable.userId, usersTable.id))
    .where(
      and(
        eq(usersTable.role, 'user'),
        eq(usersTable.status, 'active'),
        isNull(usersTable.disabledAt),
        only,
      ),
    )
    .orderBy(usersTable.createdAt, usersTable.id)
  return rows.map(({ createdAt, lastHere, ...person }) => ({
    ...person,
    joinedOn: parisToday(createdAt),
    away: parisToday(lastHere) < awaySince,
  }))
}
