import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_KINDS,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_REPEATS,
} from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  announcementPeopleTable,
  announcementsTable,
  announcementViewsTable,
  captureInvitesTable,
  stoppedInvitesTable,
} from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { AnnouncementRetentionJob } from './announcement-retention.job'

/**
 * The database rules of the admin's messages (#1850, migration 0148): each
 * one gets a write that breaks it. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const CHECK = '23514'
const FOREIGN_KEY = '23503'
const UNIQUE = '23505'

describe.skipIf(!process.env.DATABASE_URL)('messages (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function refused(
    tx: Tx,
    write: (nested: Tx) => Promise<unknown>,
    code = CHECK,
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code } })
  }

  type Message = typeof announcementsTable.$inferInsert
  const TEXT: Message = {
    kind: 'text',
    title: 'Bonjour',
    audience: 'everyone',
    repeat: 'once',
    startsOn: '2027-01-02',
    endsOn: '2027-01-08',
  }
  /** The first bytes of a JPEG are all the database looks at. */
  const IMAGE = { image: '/9j/4AAQ', imageWidth: 600, imageHeight: 1200 }
  const READY: Message = { ...TEXT, kind: 'code', title: null }

  async function message(tx: Tx, change: Partial<Message> = {}) {
    const [{ id }] = await tx
      .insert(announcementsTable)
      .values({ ...TEXT, ...change })
      .returning({ id: announcementsTable.id })
    return id
  }

  async function person(
    tx: Tx,
    role: 'user' | 'admin' = 'user',
  ): Promise<string> {
    const [user] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: `${role}@example.test`,
        name: 'Personne fictive',
        role,
      })
      .returning({ id: usersTable.id })
    return user.id
  }

  it.each<[string, Message]>([
    ['an unknown kind', { ...TEXT, kind: 'poll' as never }],
    ['an unknown audience', { ...TEXT, audience: 'rich' as never }],
    ['an unknown repeat', { ...TEXT, repeat: 'hourly' as never }],
    ['an address as its page', { ...TEXT, page: 'https://x.test' as never }],
    ['a written message with no title', { ...TEXT, title: null }],
    ['a blank title', { ...TEXT, title: '  ' }],
    ['a long title', { ...TEXT, title: 'a'.repeat(41) }],
    ['a long text', { ...TEXT, body: 'a'.repeat(121) }],
    ['a ready-made one with a title', { ...READY, title: 'Bonjour' }],
    ['a ready-made one with a text', { ...READY, body: 'Bonjour' }],
    ['a ready-made one with a page', { ...READY, page: 'budget' }],
    ['a ready-made one with an image', { ...READY, ...IMAGE }],
    ['an image without its sides', { ...TEXT, image: IMAGE.image }],
    ['sides without an image', { ...TEXT, ...IMAGE, image: null }],
    ['an image that is no JPEG', { ...TEXT, ...IMAGE, image: 'iVBORw0K' }],
    [
      'a heavy image',
      { ...TEXT, ...IMAGE, image: IMAGE.image.padEnd(409_604, 'A') },
    ],
    ['a wide image', { ...TEXT, ...IMAGE, imageWidth: 1201 }],
    ['a tiny image', { ...TEXT, ...IMAGE, imageHeight: 31 }],
    ['an end before its start', { ...TEXT, endsOn: '2027-01-01' }],
    ['more than 90 days', { ...TEXT, endsOn: '2027-04-02' }],
  ])('refuses %s', async (_what, values) => {
    await inRollback(async (tx) => {
      await refused(tx, (n) => n.insert(announcementsTable).values(values))
    })
  })

  it('accepts every name of the shared lists, and 90 days', async () => {
    // A name added to `@capi/shared/announcements` needs a migration.
    await inRollback(async (tx) => {
      await message(tx, { endsOn: '2027-04-01' })
      await message(tx, IMAGE)
      for (const kind of keysOf(ANNOUNCEMENT_KINDS))
        await message(tx, { kind, title: kind === 'text' ? 'Bonjour' : null })
      for (const audience of keysOf(ANNOUNCEMENT_AUDIENCES))
        await message(tx, { audience })
      for (const repeat of keysOf(ANNOUNCEMENT_REPEATS))
        await message(tx, { repeat })
      for (const page of keysOf(ANNOUNCEMENT_PAGES)) await message(tx, { page })
    })
  })

  it('names people for an audience that is a list only', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const announcementId = await message(tx)
      await refused(tx, (n) =>
        n
          .insert(announcementPeopleTable)
          .values({ announcementId, userId, audience: 'everyone' }),
      )
      await refused(
        tx,
        (n) =>
          n
            .insert(announcementPeopleTable)
            .values({ announcementId, userId, audience: 'picked' }),
        FOREIGN_KEY,
      )
    })
  })

  it('is never for an admin account', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx, 'admin')
      const announcementId = await message(tx, { audience: 'picked' })
      await refused(tx, (n) =>
        n
          .insert(announcementPeopleTable)
          .values({ announcementId, userId, audience: 'picked' }),
      )
      await refused(tx, (n) =>
        n
          .insert(announcementViewsTable)
          .values({ announcementId, userId, lastShownOn: '2027-01-02' }),
      )
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ appOpenedAt: new Date() })
          .where(eq(usersTable.id, userId)),
      )
    })
  })

  it('offers « Saisie automatique » once per user, twice at most', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const invite = { userId, timesShown: 1, lastShownOn: '2027-01-02' }
      for (const timesShown of [0, 3])
        await refused(tx, (n) =>
          n.insert(captureInvitesTable).values({ ...invite, timesShown }),
        )
      await tx.insert(captureInvitesTable).values({ ...invite, timesShown: 2 })
      await refused(
        tx,
        (n) => n.insert(captureInvitesTable).values(invite),
        UNIQUE,
      )
      await refused(tx, (n) =>
        n.insert(stoppedInvitesTable).values({ kind: 'app' as never }),
      )
    })
  })

  it('goes 90 days after its last day, with who saw it', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const announcementId = await message(tx, { audience: 'picked' })
      await tx
        .insert(announcementPeopleTable)
        .values({ announcementId, userId, audience: 'picked' })
      await tx
        .insert(announcementViewsTable)
        .values({ announcementId, userId, lastShownOn: '2027-01-02' })

      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const job = new AnnouncementRetentionJob(DatabaseService.within(tx))
      expect(await job.run(new Date('2027-04-08T09:00:00.000Z'))).toBe(0)
      expect(await job.run(new Date('2027-04-09T09:00:00.000Z'))).toBe(1)
      expect(await tx.select().from(announcementPeopleTable)).toEqual([])
      expect(await tx.select().from(announcementViewsTable)).toEqual([])
    })
  })
})
