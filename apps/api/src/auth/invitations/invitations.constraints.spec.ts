import '#/load-env'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { webauthnCredentialsTable } from '#/auth/passkeys/passkeys.schema'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { invitationsTable } from './invitations.schema'

/**
 * The database rules of invitations (#546, migration 0062): each one gets a
 * write that breaks it. Synthetic rows; rolled back, except the race, which
 * needs two committed transactions and deletes its rows afterwards.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const LATER = () => new Date(Date.now() + 60 * 60 * 1000)

describe.skipIf(!process.env.DATABASE_URL)('invitations (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 3 })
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

  async function refused(tx: Tx, write: (nested: Tx) => Promise<unknown>) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code: '23514' } })
  }

  async function invited(tx: Tx | Db, email: string) {
    const [user] = await tx
      .insert(usersTable)
      .values({ email, name: 'Invité fictif', status: 'invited' })
      .returning({ id: usersTable.id })
    const [invitation] = await tx
      .insert(invitationsTable)
      .values({
        userId: user.id,
        codeHash: email.padEnd(64, '0').slice(0, 64),
        expiresAt: LATER(),
      })
      .returning({ id: invitationsTable.id })
    return { userId: user.id, invitationId: invitation.id }
  }

  it('keeps an invited user without a password', async () => {
    await inRollback(async (tx) => {
      const { userId } = await invited(tx, 'a@example.test')
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ passwordHash: 'synthetic-hash' })
          .where(eq(usersTable.id, userId)),
      )
    })
  })

  it('refuses a passkey or an access token for an invited user', async () => {
    await inRollback(async (tx) => {
      const { userId } = await invited(tx, 'b@example.test')
      await refused(tx, (n) =>
        n.insert(webauthnCredentialsTable).values({
          userId,
          credentialId: 'synthetic-credential',
          publicKey: 'synthetic-key',
          deviceType: 'singleDevice',
          name: 'Passkey',
        }),
      )
      await refused(tx, (n) =>
        n.insert(personalAccessTokensTable).values({
          userId,
          name: 'Jeton',
          tokenHash: 'b'.repeat(64),
          tokenPrefix: 'capi_bbbb',
          scope: 'read',
        }),
      )
    })
  })

  it('never turns an active user back into an invited one', async () => {
    await inRollback(async (tx) => {
      const [user] = await tx
        .insert(usersTable)
        .values({ ...acceptedTerms(), email: 'c@example.test', name: 'Actif' })
        .returning({ id: usersTable.id })
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ status: 'invited' })
          .where(eq(usersTable.id, user.id)),
      )
    })
  })

  it('keeps an invitation used or revoked, never both, and spent for good', async () => {
    await inRollback(async (tx) => {
      const { invitationId } = await invited(tx, 'd@example.test')
      await refused(tx, (n) =>
        n
          .update(invitationsTable)
          .set({ usedAt: new Date(), revokedAt: new Date() })
          .where(eq(invitationsTable.id, invitationId)),
      )
      await tx
        .update(invitationsTable)
        .set({ revokedAt: new Date() })
        .where(eq(invitationsTable.id, invitationId))
      await refused(tx, (n) =>
        n
          .update(invitationsTable)
          .set({ revokedAt: null })
          .where(eq(invitationsTable.id, invitationId)),
      )
      await refused(tx, (n) =>
        n
          .update(invitationsTable)
          .set({ expiresAt: LATER() })
          .where(eq(invitationsTable.id, invitationId)),
      )
    })
  })

  it('allows one live invitation per user', async () => {
    await inRollback(async (tx) => {
      const { userId } = await invited(tx, 'e@example.test')
      await expect(
        tx.transaction((n) =>
          n.insert(invitationsTable).values({
            userId,
            codeHash: 'e'.repeat(64),
            expiresAt: LATER(),
          }),
        ),
      ).rejects.toMatchObject({ cause: { code: '23505' } })
    })
  })

  describe('a link to share (#1693, migration 0139)', () => {
    async function shared(tx: Tx, n: string) {
      const [row] = await tx
        .insert(invitationsTable)
        .values({
          firstName: 'Camille',
          tester: true,
          codeHash: n.repeat(64),
          expiresAt: LATER(),
        })
        .returning({ id: invitationsTable.id })
      return row.id
    }

    it('has a user, a first name or both, and never a blank one', async () => {
      await inRollback(async (tx) => {
        const code = { codeHash: '1'.repeat(64), expiresAt: LATER() }
        await refused(tx, (n) => n.insert(invitationsTable).values(code))
        await refused(tx, (n) =>
          n.insert(invitationsTable).values({ ...code, firstName: '  ' }),
        )
        await shared(tx, '1')
      })
    })

    it('keeps « tester » for a shared link: the user says it otherwise', async () => {
      await inRollback(async (tx) => {
        const { invitationId } = await invited(tx, 'f@example.test')
        await refused(tx, (n) =>
          n
            .update(invitationsTable)
            .set({ tester: true })
            .where(eq(invitationsTable.id, invitationId)),
        )
      })
    })

    it('is not used without a user, nor given another one', async () => {
      await inRollback(async (tx) => {
        const id = await shared(tx, '2')
        const { userId } = await invited(tx, 'g@example.test')
        const [guest] = await tx
          .insert(usersTable)
          .values({ email: 'h@example.test', name: 'C', status: 'invited' })
          .returning({ id: usersTable.id })
        const set = (
          n: Tx,
          values: Partial<typeof invitationsTable.$inferInsert>,
        ) =>
          n
            .update(invitationsTable)
            .set(values)
            .where(eq(invitationsTable.id, id))
        await refused(tx, (n) => set(n, { usedAt: new Date() }))
        await set(tx, { userId: guest.id })
        await refused(tx, (n) => set(n, { userId }))
        await refused(tx, (n) => set(n, { userId: null }))
        await refused(tx, (n) => set(n, { firstName: null, tester: false }))
      })
    })

    it('never makes an account whose address is already verified', async () => {
      await inRollback(async (tx) => {
        const id = await shared(tx, '3')
        const [guest] = await tx
          .insert(usersTable)
          .values({ email: 'i@example.test', name: 'C', status: 'invited' })
          .returning({ id: usersTable.id })
        await tx
          .update(invitationsTable)
          .set({ userId: guest.id })
          .where(eq(invitationsTable.id, id))
        const activate = (n: Tx, emailVerifiedAt: Date | null) =>
          n
            .update(usersTable)
            .set({ ...acceptedTerms(), status: 'active', emailVerifiedAt })
            .where(eq(usersTable.id, guest.id))
        await refused(tx, (n) => activate(n, new Date()))
        await activate(tx, null)
        // The emailed link, once the account is there.
        await tx
          .update(usersTable)
          .set({ emailVerifiedAt: new Date() })
          .where(eq(usersTable.id, guest.id))
      })
    })
  })

  it('lets only one of two concurrent uses spend a code', async () => {
    const email = `race-${crypto.randomUUID()}@example.test`
    const { invitationId, userId } = await invited(db, email)
    const spend = (tx: Tx) =>
      tx
        .update(invitationsTable)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(invitationsTable.id, invitationId),
            isNull(invitationsTable.usedAt),
            isNull(invitationsTable.revokedAt),
          ),
        )
        .returning({ id: invitationsTable.id })
    try {
      let releaseFirst!: () => void
      const firstHolds = new Promise<void>((resolve) => {
        releaseFirst = resolve
      })
      let firstSpent!: () => void
      const spentByFirst = new Promise<void>((resolve) => {
        firstSpent = resolve
      })
      const first = db.transaction(async (tx) => {
        const rows = await spend(tx)
        firstSpent()
        await firstHolds
        return rows.length
      })
      await spentByFirst
      // The second waits on the first's row lock, then sees it used.
      const second = db.transaction(async (tx) => (await spend(tx)).length)
      await new Promise((resolve) => setTimeout(resolve, 100))
      releaseFirst()
      expect(await Promise.all([first, second])).toEqual([1, 0])
    } finally {
      // Committed above: the instance it claimed is never-used again (#547).
      // At once: between the two, a claimed instance without a user would
      // refuse the user another spec inserts at that moment.
      await db.transaction(async (tx) => {
        await tx.delete(usersTable).where(eq(usersTable.id, userId))
        await tx.execute(
          sql`delete from instance_claim where not exists (select 1 from users)`,
        )
      })
    }
  })
})
