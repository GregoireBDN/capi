import '#/load-env'
import { eq, inArray, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { invitationsTable } from '#/auth/invitations/invitations.schema'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { adminAuditTable } from './admin-audit.schema'
import {
  ExpiredInvitationsJob,
  invitationRemovedAt,
} from './expired-invitations.job'

/**
 * Invitations never accepted go by themselves (#759) against the migrated
 * test database, the job reading as `capi_app`: 31 days after it expired an
 * invitation is gone, at 29 it stays, an accepted one or one resent never
 * goes. Synthetic users only; each test rolls back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-05T08:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS)

describe.skipIf(!process.env.DATABASE_URL)(
  'Expired invitations (database, #759)',
  () => {
    let client: postgres.Sql
    let db: Db
    let codes = 0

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

    async function user(
      tx: Tx,
      status: 'invited' | 'active',
      invitations: { expiresAt: Date; used?: boolean; revoked?: boolean }[],
    ): Promise<string> {
      const n = ++codes
      const [row] = await tx
        .insert(usersTable)
        .values({
          ...(status === 'active' ? acceptedTerms() : {}),
          email: `invite-${n}@example.test`,
          name: 'Invité fictif',
          status,
        })
        .returning({ id: usersTable.id })
      for (const invitation of invitations) {
        await tx.insert(invitationsTable).values({
          userId: row.id,
          codeHash: `${++codes}`.padStart(64, 'f'),
          expiresAt: invitation.expiresAt,
          usedAt: invitation.used ? daysAgo(200) : null,
          revokedAt: invitation.revoked ? daysAgo(200) : null,
        })
      }
      return row.id
    }

    async function run(tx: Tx): Promise<number> {
      // Read and write as the API does.
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      return new ExpiredInvitationsJob(DatabaseService.within(tx)).run(NOW)
    }

    async function remaining(tx: Tx, ids: string[]): Promise<string[]> {
      const rows = await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(inArray(usersTable.id, ids))
      return rows.map((r) => r.id)
    }

    it('removes an invitation expired 31 days ago, keeps one at 29', async () => {
      await inRollback(async (tx) => {
        const old = await user(tx, 'invited', [{ expiresAt: daysAgo(31) }])
        const recent = await user(tx, 'invited', [{ expiresAt: daysAgo(29) }])
        const live = await user(tx, 'invited', [{ expiresAt: daysAgo(-3) }])
        expect(await run(tx)).toBeGreaterThanOrEqual(1)
        expect(await remaining(tx, [old, recent, live])).toEqual(
          expect.arrayContaining([recent, live]),
        )
        expect(await remaining(tx, [old])).toEqual([])
        const invitations = await tx
          .select({ id: invitationsTable.id })
          .from(invitationsTable)
          .where(eq(invitationsTable.userId, old))
        expect(invitations).toEqual([])
      })
    })

    it('removes a shared link nobody opened, with its first name (#1693)', async () => {
      await inRollback(async (tx) => {
        const link = async (expiresAt: Date) => {
          const [row] = await tx
            .insert(invitationsTable)
            .values({
              firstName: 'Camille',
              codeHash: `${++codes}`.padStart(64, 'e'),
              expiresAt,
            })
            .returning({ id: invitationsTable.id })
          return row.id
        }
        const old = await link(daysAgo(31))
        const recent = await link(daysAgo(29))
        expect(await run(tx)).toBeGreaterThanOrEqual(1)
        const left = await tx
          .select({ id: invitationsTable.id })
          .from(invitationsTable)
          .where(inArray(invitationsTable.id, [old, recent]))
        expect(left).toEqual([{ id: recent }])
      })
    })

    it('writes the removal in the journal, done by no admin', async () => {
      await inRollback(async (tx) => {
        const old = await user(tx, 'invited', [{ expiresAt: daysAgo(45) }])
        await run(tx)
        const lines = await tx
          .select()
          .from(adminAuditTable)
          .where(eq(adminAuditTable.targetUserId, old))
        expect(lines).toHaveLength(1)
        expect(lines[0]).toMatchObject({
          adminId: null,
          action: 'cancel_invitation',
        })
      })
    })

    it('never removes a user who accepted, however old the invitation', async () => {
      await inRollback(async (tx) => {
        const accepted = await user(tx, 'active', [
          { expiresAt: daysAgo(150), used: true },
        ])
        await run(tx)
        expect(await remaining(tx, [accepted])).toEqual([accepted])
      })
    })

    it('counts from the last invitation when it was resent', async () => {
      await inRollback(async (tx) => {
        const resent = await user(tx, 'invited', [
          { expiresAt: daysAgo(60), revoked: true },
          { expiresAt: daysAgo(10) },
        ])
        await run(tx)
        expect(await remaining(tx, [resent])).toEqual([resent])
      })
    })

    it('says the day it goes: 30 days after it expired', () => {
      expect(
        invitationRemovedAt(new Date('2026-01-01T09:00:00.000Z')).toISOString(),
      ).toBe('2026-01-31T09:00:00.000Z')
    })
  },
)
