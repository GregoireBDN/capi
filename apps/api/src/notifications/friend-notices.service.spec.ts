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
  friendNoticesTable,
  sharedBudgetsTable,
  sharedClaimsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { noticeInvitationAccepted } from '#/auth/invitations/invitation-notices'
import {
  FriendNoticesService,
  NOTICE_NOTIFICATION_KIND,
  noticeMessage,
} from './friend-notices.service'
import { claimsOf } from '#/owed/linked/claim-titles'
import { NoticeExtensions } from './notification-hooks'
import type { NotificationMessage } from './notification-kinds'
import { NOTIFICATION_KINDS } from './notification-kinds'
import { isSafeNotificationText } from './notification-text'
import type { NotificationsService } from './notifications.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * What a linked friend did reaches the other in their own session (#580):
 * Alex and Sam, linked, in one rolled-back transaction as `capi_app`,
 * synthetic names and amounts only.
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
  notices: FriendNoticesService
  sent: Sent[]
  asAlex: () => Promise<void>
  asSam: () => Promise<void>
  claim: (title: string, bookedOn: string) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'FriendNoticesService (database)',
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
          const [samContact] = await tx
            .insert(contactsTable)
            .values({ name: 'Sam' })
            .returning()
          const [link] = await tx
            .insert(contactLinksTable)
            .values({ fromContactId: samContact.id, toEmail: 'sam@capi.test' })
            .returning()
          const sent: Sent[] = []
          const notifications = {
            registerInbox: () => undefined,
            notices: new NoticeExtensions().registerClaims(claimsOf),
            notify: (kind: string, message: NotificationMessage) => {
              sent.push({ kind, message })
              return Promise.resolve('sent' as const)
            },
          } as unknown as NotificationsService
          const notices = new FriendNoticesService(
            { db: tx } as never,
            notifications,
          )
          // Sam is told of the request, then accepts it.
          await asSam()
          await notices.deliver()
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
          const claim = (title: string, bookedOn: string) =>
            tx
              .insert(sharedClaimsTable)
              .values({
                linkId: link.id,
                toUserId: sam.id,
                title,
                bookedOn,
                amountCents: 2202,
              })
              .returning()
              .then(([row]) => row.id)
          await fn({
            tx,
            alexId,
            samId: sam.id,
            linkId: link.id,
            samContact: samContact.id,
            alexContact: alexContact.id,
            notices,
            sent,
            asAlex,
            asSam,
            claim,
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

    function expectNoAmount(sent: Sent[]) {
      for (const { message } of sent) {
        expect(isSafeNotificationText(message.title)).toBe(true)
        expect(isSafeNotificationText(message.body ?? '')).toBe(true)
        expect(`${message.title} ${message.body ?? ''}`).not.toMatch(/22/)
      }
    }

    it('tells Sam that Alex asks to link, and Alex that Sam accepted, once each', async () => {
      await withFixture(
        async ({ notices, sent, asAlex, asSam, samContact }) => {
          expect(sent).toEqual([
            {
              kind: 'link_requested',
              message: {
                title: 'Spec owner veut te relier dans Capi',
                body: 'À accepter dans Remboursements',
                url: '/owed',
              },
            },
          ])
          await asSam()
          await notices.deliver()
          expect(sent).toHaveLength(1)
          await asAlex()
          await notices.deliver()
          expect(sent[1]).toEqual({
            kind: 'link_requested',
            message: {
              title: 'Sam a accepté ton lien',
              body: 'Vous pouvez partager vos dépenses',
              url: `/owed/${samContact}`,
            },
          })
          await notices.deliver()
          expect(sent).toHaveLength(2)
        },
      )
    })

    it('tells Sam of the expenses Alex adds, as one notification, without an amount', async () => {
      await withFixture(
        async ({ notices, sent, asAlex, asSam, claim, alexContact }) => {
          await asAlex()
          await notices.deliver()
          sent.length = 0
          await claim('Restaurant', '2026-11-21')
          await claim('Cinéma', '2026-11-02')
          // Alex is not told of what he did himself.
          await notices.deliver()
          expect(sent).toEqual([])
          await asSam()
          await notices.deliver()
          expect(sent).toEqual([
            {
              kind: 'shared_expense_added',
              message: {
                title: 'Alex a ajouté 2 dépenses à partager',
                body: 'Cinéma · 2 nov.\nRestaurant · 21 nov.',
                url: `/owed/${alexContact}`,
                claimIds: [expect.any(String), expect.any(String)],
              },
            },
          ])
          expectNoAmount(sent)
        },
      )
    })

    it('tells Alex when Sam contests an expense or repays it', async () => {
      await withFixture(
        async ({ tx, notices, sent, asAlex, asSam, claim, samContact }) => {
          const taxi = await claim('Taxi', '2026-11-12')
          const dinner = await claim('Dîner', '2026-11-14')
          await notices.deliver()
          await asSam()
          await notices.deliver()
          sent.length = 0
          await tx
            .update(sharedClaimsTable)
            .set({ state: 'disputed', disputeNote: 'Pas moi' })
            .where(eq(sharedClaimsTable.id, taxi))
          await tx
            .update(sharedClaimsTable)
            .set({ toRepaidCents: 1000 })
            .where(eq(sharedClaimsTable.id, dinner))
          // Twice before Alex is told: one notice.
          await tx
            .update(sharedClaimsTable)
            .set({ toRepaidCents: 1500 })
            .where(eq(sharedClaimsTable.id, dinner))
          await asAlex()
          // What the email shows of them.
          expect(await claimsOf(tx as never, [taxi, dinner])).toMatchObject([
            { title: 'Taxi', amountCents: 2202, disputeNote: 'Pas moi' },
            { title: 'Dîner', repaidCents: 1500, remainingCents: 702 },
          ])
          await notices.deliver()
          // One transaction: the two go in either order.
          expect(sent).toHaveLength(2)
          expect(sent).toEqual(
            expect.arrayContaining([
              {
                kind: 'shared_expense_added',
                message: {
                  title: 'Sam a contesté une dépense',
                  body: 'Taxi · 12 nov.',
                  url: `/owed/${samContact}`,
                  claimIds: [taxi],
                },
              },
              {
                kind: 'friend_repaid',
                message: {
                  title: 'Sam t’a remboursé une partie',
                  body: 'Dîner · 14 nov.',
                  url: `/owed/${samContact}`,
                  claimIds: [dinner],
                },
              },
            ]),
          )
          await asSam()
          await tx
            .update(sharedClaimsTable)
            .set({ toRepaidCents: 2202 })
            .where(eq(sharedClaimsTable.id, dinner))
          await asAlex()
          await notices.deliver()
          expect(sent[2].message.title).toBe('Sam t’a remboursé')
          expectNoAmount(sent)
        },
      )
    })

    it('tells of a shared budget offered, joined and left', async () => {
      await withFixture(
        async ({
          tx,
          notices,
          sent,
          asAlex,
          asSam,
          samId: sam,
          samContact,
          alexContact,
        }) => {
          await asAlex()
          await notices.deliver()
          sent.length = 0
          const [budget] = await tx
            .insert(sharedBudgetsTable)
            .values({ firstContactId: samContact, secondUserId: sam })
            .returning()
          await asSam()
          await notices.deliver()
          expect(sent.map((s) => [s.kind, s.message.title])).toEqual([
            ['shared_budget_changed', 'Alex t’invite à un budget partagé'],
          ])
          await tx
            .update(sharedBudgetsTable)
            .set({ joinedAt: new Date(), secondContactId: alexContact })
            .where(eq(sharedBudgetsTable.id, budget.id))
          await asAlex()
          await notices.deliver()
          expect(sent[1].message).toEqual({
            title: 'Sam a rejoint ton budget partagé',
            url: '/budget',
          })
          await asSam()
          await tx.execute(
            sql`select set_config('app.leaving_shared_budget', ${budget.id}, true)`,
          )
          await tx
            .update(sharedBudgetsTable)
            .set({ secondUserId: null })
            .where(eq(sharedBudgetsTable.id, budget.id))
          await tx.execute(
            sql`select set_config('app.leaving_shared_budget', '', true)`,
          )
          await asAlex()
          await notices.deliver()
          expect(sent[2].message.title).toBe(
            'Sam a quitté votre budget partagé',
          )
        },
      )
    })

    it('tells Alex when the friend he asked joins Capi', async () => {
      await withFixture(async ({ tx, notices, sent, asAlex }) => {
        await asAlex()
        await notices.deliver()
        sent.length = 0
        const [lea] = await tx
          .insert(usersTable)
          .values({ email: 'lea@capi.test', name: 'Léa', status: 'invited' })
          .returning()
        const [leaContact] = await tx
          .insert(contactsTable)
          .values({ name: 'Léa' })
          .returning()
        await tx
          .insert(contactLinksTable)
          .values({ fromContactId: leaContact.id, toEmail: 'lea@capi.test' })
        // Not told while Léa has no account: she gets no notice.
        await setOwner(tx, lea.id)
        await noticeInvitationAccepted(tx)
        await asAlex()
        await notices.deliver()
        expect(sent).toEqual([
          {
            kind: 'invitation_accepted',
            message: {
              title: 'Léa a rejoint Capi',
              body: 'Ton lien attend sa réponse',
              url: `/owed/${leaContact.id}`,
            },
          },
        ])
        const [{ count }] = await tx.execute<{ count: number }>(
          sql`select count(*)::int as count from friend_notices where kind = 'link_requested' and to_user_id = ${lea.id}`,
        )
        expect(count).toBe(0)
      })
    })

    it('refuses a notice written as the other, between strangers, or marked told by the one who wrote it', async () => {
      await withFixture(
        async ({ tx, alexId, samId: sam, linkId, asAlex, asSam, claim }) => {
          const id = await claim('Courses', '2026-11-10')
          await asSam()
          await refused(tx, (t) =>
            t.insert(friendNoticesTable).values({
              kind: 'shared_expense_added',
              fromUserId: alexId,
              toUserId: sam,
              linkId,
              claimId: id,
            }),
          )
          const [stranger] = await tx
            .insert(usersTable)
            .values({ ...acceptedTerms(), email: 'zoe@capi.test', name: 'Zoé' })
            .returning()
          await refused(tx, (t) =>
            t.insert(friendNoticesTable).values({
              kind: 'friend_repaid',
              toUserId: stranger.id,
              linkId,
              claimId: id,
            }),
          )
          await refused(tx, (t) =>
            t.insert(friendNoticesTable).values({
              kind: 'friend_repaid',
              toUserId: alexId,
              linkId,
            }),
          )
          await asAlex()
          await refused(tx, (t) =>
            t
              .update(friendNoticesTable)
              .set({ notifiedAt: new Date() })
              .where(eq(friendNoticesTable.claimId, id)),
          )
        },
      )
    })
  },
)

describe('noticeMessage', () => {
  it('maps every notice to a live friends notification', () => {
    for (const kind of Object.values(NOTICE_NOTIFICATION_KIND)) {
      expect(NOTIFICATION_KINDS[kind]).toMatchObject({
        family: 'friends',
        live: true,
      })
    }
  })

  it('leaves out a name or a title that looks like an amount', () => {
    const message = noticeMessage({
      kind: 'shared_expense_added',
      name: 'Compte 12345678',
      contactId: null,
      claims: [
        { title: 'Loyer 450,00', bookedOn: '2026-11-01' },
        { title: 'Pizza', bookedOn: '2026-11-03' },
      ],
    })
    expect(message).toEqual({
      title: 'Nouvelles dépenses partagées',
      body: '1 nov.\nPizza · 3 nov.',
      url: '/owed',
    })
  })
})
