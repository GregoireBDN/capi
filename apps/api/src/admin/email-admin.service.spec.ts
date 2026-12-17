import '#/load-env'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { usersTable } from '#/database/schema'
import { EmailAdminService } from './email-admin.service'
import type { EmailService } from '#/email/email.service'
import { EmailSendError } from '#/email/smtp-errors'
import { acceptedTerms } from '#/user/user.schema'

/**
 * The admin's test email (#677, its screen in the admin page #560) against the test database: only an admin
 * account sees it, the test email goes to its own address, and a
 * failure answers its class. Rolled back; synthetic users only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
const ROLLBACK = Symbol('rollback')

describe.skipIf(!process.env.DATABASE_URL)('EmailAdminService', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function withUsers(
    email: Partial<EmailService>,
    fn: (
      admin: EmailAdminService,
      ids: { owner: string; friend: string },
    ) => Promise<void>,
  ) {
    await db
      .transaction(async (tx: Tx) => {
        const [owner] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'proprio@exemple.test',
            name: 'Proprio',
            role: 'admin',
          })
          .returning()
        const [friend] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'ami@exemple.test',
            name: 'Ami',
            role: 'user',
          })
          .returning()
        await fn(
          new EmailAdminService(
            DatabaseService.within(tx),
            email as EmailService,
          ),
          { owner: owner!.id, friend: friend!.id },
        )
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  const configured = {
    enabled: true,
    from: 'capi@exemple.test',
    sendTest: vi.fn().mockResolvedValue('sent'),
  }

  it('answers the admin only', async () => {
    await withUsers(configured, async (admin, { owner, friend }) => {
      await expect(admin.status(owner)).resolves.toEqual({
        admin: true,
        configured: true,
        from: 'capi@exemple.test',
      })
      await expect(admin.status(friend)).resolves.toEqual({
        admin: false,
        configured: false,
        from: null,
      })
    })
  })

  it("sends the test to the admin's own address, and refuses the others", async () => {
    await withUsers(configured, async (admin, { owner, friend }) => {
      await expect(admin.sendTest(owner)).resolves.toEqual({
        status: 'sent',
        to: 'proprio@exemple.test',
      })
      expect(configured.sendTest).toHaveBeenCalledWith('proprio@exemple.test')
      await expect(admin.sendTest(friend)).resolves.toBeNull()
    })
  })

  it('answers the SMTP error class when it fails', async () => {
    const failing = {
      ...configured,
      sendTest: vi
        .fn()
        .mockRejectedValue(new EmailSendError('test', 'EAUTH 535', 1)),
    }
    await withUsers(failing, async (admin, { owner }) => {
      await expect(admin.sendTest(owner)).resolves.toEqual({
        status: 'failed',
        to: 'proprio@exemple.test',
        error: 'EAUTH 535',
      })
    })
  })

  it('says when SMTP is not configured', async () => {
    const off = {
      ...configured,
      sendTest: vi.fn().mockResolvedValue('skipped'),
    }
    await withUsers(off, async (admin, { owner }) => {
      await expect(admin.sendTest(owner)).resolves.toMatchObject({
        status: 'not_configured',
      })
    })
  })
})
