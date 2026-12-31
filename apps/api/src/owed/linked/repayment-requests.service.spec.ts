import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  contactLinksTable,
  contactsTable,
  repaymentRequestsTable,
  sharedClaimsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import type { NotificationMessage } from '#/notifications/notification-kinds'
import { isSafeNotificationText } from '#/notifications/notification-text'
import type { NotificationsService } from '#/notifications/notifications.service'
import {
  NOTHING_TO_ASK_MESSAGE,
  repaymentMessage,
  RepaymentRequestsService,
  TOO_SOON_MESSAGE,
} from './repayment-requests.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * « Demander » (#580): Alex asks Sam to repay; Sam is told in his own
 * session, without an amount. Two users in one rolled-back transaction, as
 * `capi_app`, synthetic names and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

interface Sent {
  kind: string
  message: NotificationMessage
}

interface Fixture {
  tx: Tx
  alexId: string
  samId: string
  linkId: string
  /** Alex's contact for Sam, Sam's for Alex. */
  samContact: string
  alexContact: string
  /** Alex's unlinked contact. */
  leaContact: string
  claims: { open: string; older: string; disputed: string; repaid: string }
  requests: RepaymentRequestsService
  sent: Sent[]
  asAlex: () => Promise<void>
  asSam: () => Promise<void>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'RepaymentRequestsService (database)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          const alexId = await asSpecOwner(tx)
          const [sam] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: 'sam@capi.test',
              name: 'Sam Fictif',
            })
            .returning({ id: usersTable.id })
          const asAlex = () => setOwner(tx, alexId)
          const asSam = () => setOwner(tx, sam.id)
          const [samContact, leaContact] = await tx
            .insert(contactsTable)
            .values([{ name: 'Sam' }, { name: 'Léa' }])
            .returning()
          const [link] = await tx
            .insert(contactLinksTable)
            .values({ fromContactId: samContact.id, toEmail: 'sam@capi.test' })
            .returning()
          await asSam()
          const [alexContact] = await tx
            .insert(contactsTable)
            .values({ name: 'Alex' })
            .returning()
          await tx
            .update(contactLinksTable)
            .set({
              toUserId: sam.id,
              toContactId: alexContact.id,
              acceptedAt: new Date(),
            })
            .where(eq(contactLinksTable.id, link.id))
          await asAlex()
          const claim = (title: string, bookedOn: string, extra = {}) =>
            tx
              .insert(sharedClaimsTable)
              .values({
                linkId: link.id,
                toUserId: sam.id,
                title,
                bookedOn,
                amountCents: 2202,
                ...extra,
              })
              .returning()
              .then(([row]) => row.id)
          const open = await claim('Restaurant', '2026-11-21')
          const older = await claim('Cinéma', '2026-11-02', {
            fromRepaidCents: 1000,
          })
          const repaid = await claim('Courses', '2026-11-10', {
            fromRepaidCents: 2202,
          })
          const disputed = await claim('Taxi', '2026-11-12')
          await asSam()
          await tx
            .update(sharedClaimsTable)
            .set({ state: 'disputed', disputeNote: 'Pas moi' })
            .where(eq(sharedClaimsTable.id, disputed))
          await asAlex()

          const sent: Sent[] = []
          const notifications = {
            registerInbox: () => undefined,
            notify: (kind: string, message: NotificationMessage) => {
              sent.push({ kind, message })
              return Promise.resolve('sent' as const)
            },
          } as unknown as NotificationsService
          const requests = new RepaymentRequestsService(
            { db: tx } as never,
            notifications,
          )
          await fn({
            tx,
            alexId,
            samId: sam.id,
            linkId: link.id,
            samContact: samContact.id,
            alexContact: alexContact.id,
            leaContact: leaContact.id,
            claims: { open, older, disputed, repaid },
            requests,
            sent,
            asAlex,
            asSam,
          })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    async function refused(tx: Tx, write: (t: Tx) => Promise<unknown>) {
      await expect(
        tx.transaction(async (nested) => {
          await write(nested)
        }),
      ).rejects.toMatchObject({ cause: { code: '23514' } })
    }

    it('lists the open claims, oldest first, without the contested or repaid ones', async () => {
      await withFixture(async ({ requests, samContact, claims }) => {
        const status = await requests.status(samContact)
        expect(status).toEqual({
          claims: [
            {
              id: claims.older,
              title: 'Cinéma',
              bookedOn: '2026-11-02',
              remainingCents: 1202,
            },
            {
              id: claims.open,
              title: 'Restaurant',
              bookedOn: '2026-11-21',
              remainingCents: 2202,
            },
          ],
          lastRequestedAt: null,
          nextAllowedAt: null,
        })
      })
    })

    it('asks once every 7 days, and Sam is told once, without an amount', async () => {
      await withFixture(
        async ({
          tx,
          requests,
          samContact,
          alexContact,
          sent,
          asSam,
          asAlex,
        }) => {
          const asked = await requests.request(samContact)
          expect(asked.lastRequestedAt).not.toBeNull()
          expect(asked.nextAllowedAt).not.toBeNull()
          await expect(requests.request(samContact)).rejects.toThrow(
            TOO_SOON_MESSAGE,
          )

          // Alex's own inbox has nothing.
          await requests.deliver()
          expect(sent).toEqual([])

          await asSam()
          await requests.deliver()
          expect(sent).toEqual([
            {
              kind: 'repayment_requested',
              message: {
                title: 'Alex te demande un remboursement',
                body: 'Cinéma · 2 nov.\nRestaurant · 21 nov.',
                url: `/owed/${alexContact}`,
                // Their ids, for the email alone.
                claimIds: [expect.any(String), expect.any(String)],
              },
            },
          ])
          expect(isSafeNotificationText(sent[0].message.body!)).toBe(true)
          const [row] = await tx.select().from(repaymentRequestsTable)
          expect(row.notifiedAt).not.toBeNull()
          await requests.deliver()
          expect(sent).toHaveLength(1)
          await asAlex()
        },
      )
    })

    it('refuses a contact that is not linked, and a person who owes nothing', async () => {
      await withFixture(
        async ({ requests, leaContact, alexContact, asSam }) => {
          await expect(requests.status(leaContact)).resolves.toEqual({
            claims: [],
            lastRequestedAt: null,
            nextAllowedAt: null,
          })
          await expect(requests.request(leaContact)).rejects.toThrow(
            NOTHING_TO_ASK_MESSAGE,
          )
          await asSam()
          // Sam is owed nothing by Alex.
          await expect(requests.request(alexContact)).rejects.toThrow(
            NOTHING_TO_ASK_MESSAGE,
          )
          // Sam can't use Alex's contact either.
          await expect(requests.status(alexContact)).resolves.toMatchObject({
            claims: [],
          })
        },
      )
    })

    it('is a database rule: who asks, for what, how often, and who marks it told', async () => {
      await withFixture(
        async ({ tx, alexId, samId, linkId, claims, asSam, asAlex }) => {
          const ask = (t: Tx, claimIds: string[], extra = {}) =>
            t.insert(repaymentRequestsTable).values({
              linkId,
              toUserId: samId,
              claimIds,
              ...extra,
            })
          // Only open, uncontested claims of the asker on that link.
          await refused(tx, (t) => ask(t, [claims.disputed]))
          await refused(tx, (t) => ask(t, [claims.repaid]))
          await refused(tx, (t) => ask(t, []))
          // Sam can't ask for what Alex is owed, nor in Alex's name.
          await asSam()
          await refused(tx, (t) =>
            t.insert(repaymentRequestsTable).values({
              linkId,
              toUserId: alexId,
              claimIds: [claims.open],
            }),
          )
          await refused(tx, (t) =>
            ask(t, [claims.open], { fromUserId: alexId }),
          )
          await asAlex()
          // Not told at once, and not back-dated past the 7 days.
          await refused(tx, (t) =>
            ask(t, [claims.open], { notifiedAt: new Date() }),
          )
          const [first] = await ask(tx, [claims.open], {
            createdAt: new Date('2020-01-01T00:00:00Z'),
          }).returning()
          expect(first.createdAt.getFullYear()).toBeGreaterThan(2020)
          await refused(tx, (t) => ask(t, [claims.older]))
          // Never changed; only Sam marks it told, once.
          await refused(tx, (t) =>
            t
              .update(repaymentRequestsTable)
              .set({ claimIds: [claims.older] })
              .where(eq(repaymentRequestsTable.id, first.id)),
          )
          await refused(tx, (t) =>
            t
              .update(repaymentRequestsTable)
              .set({ notifiedAt: new Date() })
              .where(eq(repaymentRequestsTable.id, first.id)),
          )
          await asSam()
          await tx
            .update(repaymentRequestsTable)
            .set({ notifiedAt: new Date() })
            .where(eq(repaymentRequestsTable.id, first.id))
          await refused(tx, (t) =>
            t
              .update(repaymentRequestsTable)
              .set({ notifiedAt: new Date('2027-01-01T00:00:00Z') })
              .where(eq(repaymentRequestsTable.id, first.id)),
          )
          // A third user sees nothing.
          await asAlex()
          const [lou] = await tx
            .insert(usersTable)
            .values({ ...acceptedTerms(), email: 'lou@capi.test', name: 'Lou' })
            .returning({ id: usersTable.id })
          await setOwner(tx, lou.id)
          const seen = await tx.execute(
            sql`select count(*)::int as n from repayment_requests`,
          )
          expect(seen[0]).toEqual({ n: 0 })
          await asAlex()
        },
      )
    })
  },
)

describe('repaymentMessage', () => {
  it('names the asker and the claims, never an amount or a number', () => {
    expect(
      repaymentMessage('Alex', 'c1', [
        { title: 'Dîner', bookedOn: '2026-11-19' },
        { title: 'Remboursé 12,50', bookedOn: '2026-11-20' },
        { title: 'Cinéma', bookedOn: '2026-11-21' },
        { title: 'Taxi', bookedOn: '2026-11-22' },
        { title: 'Musée', bookedOn: '2026-11-23' },
      ]),
    ).toEqual({
      title: 'Alex te demande un remboursement',
      body: 'Dîner · 19 nov.\n20 nov.\nCinéma · 21 nov.\net 2 autres',
      url: '/owed/c1',
    })
    expect(repaymentMessage('Carte 1234567', 'c1', [])).toEqual({
      title: 'Demande de remboursement',
      url: '/owed/c1',
    })
  })

  it('always fits the notification queue', () => {
    const long = 'x'.repeat(80)
    const message = repaymentMessage(
      'A'.repeat(40),
      'c1',
      Array.from({ length: 9 }, () => ({
        title: long,
        bookedOn: '2026-11-30',
      })),
    )
    expect(message.title.length).toBeLessThanOrEqual(80)
    expect(message.body!.length).toBeLessThanOrEqual(160)
  })
})
