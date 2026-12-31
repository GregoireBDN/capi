import '#/load-env'
import { ConflictException, NotFoundException } from '@nestjs/common'
import { eq, sql } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  contactLinksTable,
  contactsTable,
  importsTable,
  receivablesTable,
  sharedClaimsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import { asSpecOwner, asTableOwner } from '#/database/testing/spec-owner'
import {
  asSpecRequest,
  giveSpecKeys,
  type SpecKeys,
} from '#/database/testing/spec-keys'
import { sharedObjectKeysTable } from '#/auth/keys/shared-object-keys.schema'
import { userKeysTable } from '#/auth/keys/user-keys.schema'
import {
  LOCKED_TEXT,
  setUserTextEncryption,
  TextLockedError,
} from '#/common/encryption/user-text'
import { RecurringService } from '#/recurring/recurring.service'
import { TransactionsService } from '#/transactions/transactions.service'
import { OwedService } from '../owed.service'
import { claimsOf } from './claim-titles'
import { LinkedService } from './linked.service'
import { acceptedTerms } from '#/user/user.schema'

/**
 * A contact linked to a Capi user (#561), two users in one rolled-back
 * transaction: Alex notes, Sam owes. Each acts in their own scope
 * (`app.user_id`, as the API sets it per request), as `capi_app`. Synthetic
 * names, labels and amounts only.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-11-30T11:00:00Z')
const SAM_EMAIL = 'sam@capi.test'

interface Side {
  id: string
  owed: OwedService
  linked: LinkedService
  transactions: TransactionsService
  /** Acts as this user from now on. */
  act: () => Promise<void>
}

interface Fixture {
  tx: Tx
  alex: Side
  sam: Side
  /** Alex's contact for Sam. */
  samContact: string
  /** A bank row of Alex's, in Restaurants. */
  alexRow: (amountCents: number, label?: string) => Promise<string>
  /** Asks, accepts: Sam names Alex « Alex ». */
  link: () => Promise<void>
  /** Sam's view of the single item Alex noted. */
  samItem: () => Promise<
    Awaited<ReturnType<OwedService['contactOwed']>>['iOwe']['open'][number]
  >
}

describe.skipIf(!process.env.DATABASE_URL)('LinkedService (database)', () => {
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
        const [samUser] = await tx
          .insert(usersTable)
          .values({ ...acceptedTerms(), email: SAM_EMAIL, name: 'Sam Fictif' })
          .returning({ id: usersTable.id })
        const side = (id: string): Side => {
          const database = { db: tx } as never
          const transactions = new TransactionsService(database)
          const linked = new LinkedService(database)
          return {
            id,
            linked,
            transactions,
            owed: new OwedService(
              database,
              new RecurringService(database),
              linked,
            ),
            act: () => setOwner(tx, id),
          }
        }
        const alex = side(alexId)
        const sam = side(samUser.id)

        const [account] = await tx
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' })
          .returning()
        const [bankImport] = await tx
          .insert(importsTable)
          .values({
            accountId: account.id,
            source: 'cic_csv',
            fileName: 'releve-fictif.csv',
            fileHash: 'fixture',
            committedAt: new Date('2026-11-30T09:00:00Z'),
          })
          .returning()
        const [restaurants, refunds] = await tx
          .insert(categoriesTable)
          .values([
            {
              slug: 'linked_restaurants',
              name: 'Restaurants',
              kind: 'expense',
            },
            { slug: 'linked_refunds', name: 'Remboursés', kind: 'income' },
          ])
          .returning()
        const [samContact] = await tx
          .insert(contactsTable)
          .values({ name: 'Sam' })
          .returning()
        const alexRow = async (
          amountCents: number,
          label = 'CB PIZZERIA FICTIVE',
        ) => {
          const [row] = await tx
            .insert(transactionsTable)
            .values({
              accountId: account.id,
              importId: bankImport.id,
              bookingDate: '2026-11-28',
              amountCents,
              rawLabel: label,
              kind: amountCents < 0 ? 'expense' : 'income',
              categoryId: amountCents < 0 ? restaurants.id : refunds.id,
              dedupeHash: randomUUID().replace(/-/g, ''),
            })
            .returning({ id: transactionsTable.id })
          return row.id
        }
        const link = async () => {
          await alex.act()
          await alex.linked.ask(samContact.id, { email: SAM_EMAIL })
          await sam.act()
          const [request] = await sam.linked.incoming()
          await sam.linked.accept({ linkId: request.id, contactName: 'Alex' })
        }
        const samItem = async () => {
          // Alex's open shares are shared at his next read or write.
          await alex.act()
          await alex.owed.summary(NOW)
          await sam.act()
          const summary = await sam.owed.summary(NOW)
          const row =
            summary.iOwe.contacts.find((c) => c.name === 'Alex') ??
            summary.iOwe.settled.find((c) => c.name === 'Alex')!
          const detail = await sam.owed.contactOwed(row.contactId, NOW)
          return [...detail.iOwe.open, ...detail.iOwe.history][0]
        }
        await fn({
          tx,
          alex,
          sam,
          samContact: samContact.id,
          alexRow,
          link,
          samItem,
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  /** `write` fails with the Postgres error `code`, in a savepoint. */
  async function refused(
    tx: Tx,
    code: string,
    write: (t: Tx) => Promise<unknown>,
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
        await nested.execute(sql`set constraints all immediate`)
      }),
    ).rejects.toMatchObject({ cause: { code } })
  }

  it('links only once both accepted, by email, without telling whether it exists', async () => {
    await withFixture(async ({ alex, sam, samContact }) => {
      await alex.act()
      const asked = await alex.linked.ask(samContact, {
        email: ' Sam@Capi.test ',
      })
      expect(asked).toEqual({
        state: 'asked',
        email: SAM_EMAIL,
        userName: null,
      })
      // Unknown email: the same answer.
      const [lea] = await alex.owed
        .createContact({ name: 'Léa' })
        .then((c) => [c.id])
      expect(await alex.linked.ask(lea, { email: 'nobody@capi.test' })).toEqual(
        {
          state: 'asked',
          email: 'nobody@capi.test',
          userName: null,
        },
      )
      await expect(
        alex.linked.ask(samContact, { email: SAM_EMAIL }),
      ).rejects.toThrow(ConflictException)
      // Alex can't accept his own request.
      const [own] = await alex.linked.incoming()
      expect(own).toBeUndefined()

      await sam.act()
      const requests = await sam.linked.incoming()
      expect(requests).toEqual([
        {
          id: expect.any(String),
          fromName: 'Spec owner',
          askedAt: expect.any(Date),
        },
      ])
      await sam.linked.accept({ linkId: requests[0].id, contactName: 'Alex' })
      const samContacts = await sam.owed.listContacts()
      expect(samContacts).toMatchObject([
        {
          name: 'Alex',
          link: { state: 'linked', userName: 'Spec owner', email: null },
        },
      ])
      await alex.act()
      const alexContacts = await alex.owed.listContacts()
      expect(alexContacts.find((c) => c.id === samContact)?.link).toEqual({
        state: 'linked',
        email: SAM_EMAIL,
        userName: 'Sam Fictif',
      })
      expect(alexContacts.find((c) => c.id === lea)?.link?.state).toBe('asked')
    })
  })

  it('shows what one notes as owed on the other side, with a title, never the bank label', async () => {
    await withFixture(
      async ({ alex, sam, samContact, alexRow, link, samItem }) => {
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        // Nothing is shared before the link.
        await sam.act()
        expect((await sam.owed.summary(NOW)).iOwe.contacts).toEqual([])

        await link()
        const item = await samItem()
        expect(item).toMatchObject({
          direction: 'i_owe',
          amountCents: 4_500,
          leftCents: 4_500,
          bookingDate: '2026-11-28',
          label: 'Restaurants',
          shared: { notedBy: 'them', state: 'new', otherName: 'Spec owner' },
        })
        expect(JSON.stringify(item)).not.toContain('PIZZERIA')
        const summary = await sam.owed.summary(NOW)
        expect(summary.iOwe.contacts).toMatchObject([
          { name: 'Alex', owedCents: 4_500, linked: true, newCount: 1 },
        ])
        // Sam's part counts in Sam's spending, as « Quelqu’un a payé pour moi ».
        expect(
          (await sam.transactions.summary({ month: '2026-11' })).expenseCents,
        ).toBe(-4_500)
        // Idempotent: a second read writes nothing new.
        await sam.owed.summary(NOW)
        expect((await samItem()).id).toBe(item.id)

        // « D’accord », then « Contester »: Alex sees each answer.
        await sam.linked.agree(item.id)
        await alex.act()
        const alexItem = async () =>
          (await alex.owed.contactOwed(samContact, NOW)).owedToMe.open[0]
        expect((await alexItem()).shared).toMatchObject({
          notedBy: 'me',
          state: 'accepted',
          otherName: 'Sam Fictif',
        })
        await sam.act()
        await sam.linked.dispute(item.id, 'Déjà payé')
        await alex.act()
        expect((await alexItem()).shared).toMatchObject({
          state: 'disputed',
          disputeNote: 'Déjà payé',
        })

        // A new amount or title asks again, and Sam's side follows.
        await alex.owed.updateReceivable((await alexItem()).id, {
          amountCents: 3_000,
        })
        await alex.linked.setTitle((await alexItem()).id, 'Pizzas')
        await alex.owed.contactOwed(samContact, NOW)
        expect((await alexItem()).shared).toMatchObject({
          state: 'new',
          title: 'Pizzas',
        })
        expect(await samItem()).toMatchObject({
          amountCents: 3_000,
          shared: { state: 'new', title: 'Pizzas', disputeNote: null },
        })
        expect(
          (await sam.transactions.summary({ month: '2026-11' })).expenseCents,
        ).toBe(-3_000)
      },
    )
  })

  it('settles both sides: a repayment on one side, letting go on the other', async () => {
    await withFixture(
      async ({ alex, sam, samContact, alexRow, link, samItem }) => {
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        await link()
        const item = await samItem()
        // Sam repays 2 000 in cash: Alex's side is settled too.
        await sam.owed.linkRepayment(
          {
            items: [{ receivableId: item.id, amountCents: 2_000 }],
            paidOn: '2026-11-29',
          },
          NOW,
        )
        await sam.owed.summary(NOW)
        await alex.act()
        const alexItem = async () =>
          [
            ...(await alex.owed.contactOwed(samContact, NOW)).owedToMe.open,
            ...(await alex.owed.contactOwed(samContact, NOW)).owedToMe.history,
          ][0]
        const mirrored = await alexItem()
        expect(mirrored).toMatchObject({ repaidCents: 2_000, leftCents: 2_500 })
        expect(mirrored.payments).toMatchObject([
          { amountCents: 2_000, mirrored: true },
        ])
        // Unlinking it is the other side's: refused here.
        await expect(
          alex.owed.deletePayment(mirrored.payments[0].id),
        ).rejects.toThrow(ConflictException)
        // Alex's own transfer of Sam's 2 000 takes the mirrored part's place.
        const transfer = await alexRow(2_000, 'VIR SAM FICTIF')
        await alex.owed.linkRepayment(
          {
            transactionId: transfer,
            items: [{ receivableId: mirrored.id, amountCents: 2_000 }],
          },
          NOW,
        )
        const replaced = await alexItem()
        expect(replaced).toMatchObject({ repaidCents: 2_000, leftCents: 2_500 })
        expect(replaced.payments).toMatchObject([
          { amountCents: 2_000, mirrored: false, transactionId: transfer },
        ])
        // Sam's side is unchanged: his own 2 000, nothing mirrored.
        expect(await samItem()).toMatchObject({
          repaidCents: 2_000,
          leftCents: 2_500,
        })
        await alex.act()

        // Letting go is Alex's: Sam's side follows, Sam can't do it himself.
        const other = await alexRow(-2_000, 'CB CINEMA FICTIF')
        await alex.owed.createShares({
          transactionId: other,
          shares: [{ contactId: samContact, amountCents: 1_000 }],
        })
        await alex.owed.contactOwed(samContact, NOW)
        await sam.act()
        const cinema = (
          await sam.owed.contactOwed((await sam.owed.listContacts())[0].id, NOW)
        ).iOwe.open.find((i) => i.amountCents === 1_000)!
        await expect(sam.owed.forgive(cinema.id, {}, NOW)).rejects.toThrow(
          ConflictException,
        )
        await expect(sam.owed.deleteReceivable(cinema.id)).rejects.toThrow(
          ConflictException,
        )
        await alex.act()
        const alexCinema = (
          await alex.owed.contactOwed(samContact, NOW)
        ).owedToMe.open.find((i) => i.amountCents === 1_000)!
        await alex.owed.forgive(alexCinema.id, {}, NOW)
        await alex.owed.summary(NOW)
        await sam.act()
        await sam.owed.summary(NOW)
        const forgiven = await sam.owed.findReceivable(cinema.id)
        expect(forgiven).toMatchObject({
          forgivenCents: 1_000,
          leftCents: 0,
          state: 'forgiven',
        })
      },
    )
  })

  it('keeps each side’s history when they unlink, and drops what was removed unsettled', async () => {
    await withFixture(
      async ({ alex, sam, samContact, alexRow, link, samItem }) => {
        const first = await alexRow(-9_000)
        const second = await alexRow(-5_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: first,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        await alex.owed.createShares({
          transactionId: second,
          shares: [{ contactId: samContact, amountCents: 2_500 }],
        })
        await link()
        await samItem()
        // Alex removes the second share: gone on Sam's side too.
        await alex.act()
        const alexOpen = (await alex.owed.contactOwed(samContact, NOW)).owedToMe
          .open
        await alex.owed.deleteReceivable(
          alexOpen.find((i) => i.amountCents === 2_500)!.id,
        )
        await sam.act()
        const samContactId = (await sam.owed.listContacts())[0].id
        expect(
          (await sam.owed.contactOwed(samContactId, NOW)).iOwe.open.map(
            (i) => i.amountCents,
          ),
        ).toEqual([4_500])

        // Unlinking: nothing shared any more, each side keeps its rows.
        await sam.linked.unlink(samContactId)
        const after = await sam.owed.contactOwed(samContactId, NOW)
        expect(after.iOwe.open).toMatchObject([
          { amountCents: 4_500, shared: null },
        ])
        expect(after.contact.link).toBeNull()
        await alex.act()
        expect(
          (await alex.owed.contactOwed(samContact, NOW)).owedToMe.open,
        ).toMatchObject([{ amountCents: 4_500, shared: null }])
      },
    )
  })

  it('never lets one side read the other’s private rows, before or after linking', async () => {
    await withFixture(
      async ({ tx, alex, sam, samContact, alexRow, link, samItem }) => {
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        const peek = async () => ({
          accounts: await tx.select().from(accountsTable),
          transactions: await tx
            .select()
            .from(transactionsTable)
            .where(sql`${transactionsTable.rawLabel} like 'CB %'`),
          contacts: await tx
            .select()
            .from(contactsTable)
            .where(eq(contactsTable.id, samContact)),
          receivables: await tx
            .select()
            .from(receivablesTable)
            .where(eq(receivablesTable.direction, 'owed_to_me')),
        })
        await sam.act()
        expect(await peek()).toEqual({
          accounts: [],
          transactions: [],
          contacts: [],
          receivables: [],
        })
        await link()
        await samItem()
        expect(await peek()).toEqual({
          accounts: [],
          transactions: [],
          contacts: [],
          receivables: [],
        })
        // What Sam reads of Alex: the link and the claim, nothing else.
        const [claim] = await tx.select().from(sharedClaimsTable)
        expect(claim).toMatchObject({
          title: 'Restaurants',
          amountCents: 4_500,
        })
        // A third user reads neither.
        const [third] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'tiers@capi.test',
            name: 'Tiers',
          })
          .returning({ id: usersTable.id })
        await setOwner(tx, third.id)
        expect(await tx.select().from(sharedClaimsTable)).toEqual([])
        expect(await tx.select().from(contactLinksTable)).toEqual([])
        await expect(
          new LinkedService({ db: tx } as never).decline(claim.linkId),
        ).rejects.toThrow(NotFoundException)
      },
    )
  })

  describe('database rules', () => {
    it('lets each side write only its own columns, the same amount on both sides', async () => {
      await withFixture(
        async ({ tx, alex, samContact, alexRow, link, samItem }) => {
          const dinner = await alexRow(-9_000)
          await alex.act()
          await alex.owed.createShares({
            transactionId: dinner,
            shares: [{ contactId: samContact, amountCents: 4_500 }],
          })
          await link()
          const item = await samItem()
          const [claim] = await tx.select().from(sharedClaimsTable)

          // Sam can't change what Alex noted, nor its amount.
          await refused(tx, '23514', (t) =>
            t
              .update(sharedClaimsTable)
              .set({ amountCents: 1 })
              .where(eq(sharedClaimsTable.id, claim.id)),
          )
          await refused(tx, '23514', (t) =>
            t
              .update(sharedClaimsTable)
              .set({ title: 'Autre' })
              .where(eq(sharedClaimsTable.id, claim.id)),
          )
          // Sam's side keeps the claim's amount.
          await refused(tx, '23514', (t) =>
            t
              .update(receivablesTable)
              .set({ amountCents: 100 })
              .where(eq(receivablesTable.id, item.id)),
          )
          // Sam's side can't be deleted while the claim holds it.
          await refused(tx, '23514', (t) =>
            t
              .delete(transactionsTable)
              .where(eq(transactionsTable.id, item.transactionId)),
          )
          // Alex can't answer for Sam, nor change the claim alone.
          await alex.act()
          await refused(tx, '23514', (t) =>
            t
              .update(sharedClaimsTable)
              .set({ state: 'accepted' })
              .where(eq(sharedClaimsTable.id, claim.id)),
          )
          await refused(tx, '23514', (t) =>
            t
              .update(sharedClaimsTable)
              .set({ amountCents: 1_000 })
              .where(eq(sharedClaimsTable.id, claim.id)),
          )
          // A claim joins the two members of an accepted link only.
          const [third] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: 'tiers@capi.test',
              name: 'Tiers',
            })
            .returning({ id: usersTable.id })
          await refused(tx, '23514', (t) =>
            t.insert(sharedClaimsTable).values({
              linkId: claim.linkId,
              toUserId: third.id,
              title: 'X',
              bookedOn: '2026-11-28',
              amountCents: 100,
            }),
          )
          // Alex can't accept his own link for Sam, nor ask himself.
          await refused(tx, '23514', (t) =>
            t
              .update(contactLinksTable)
              .set({ toUserId: third.id })
              .where(eq(contactLinksTable.id, claim.linkId)),
          )
          const [lea] = await tx
            .insert(contactsTable)
            .values({ name: 'Léa' })
            .returning()
          await refused(tx, '23514', (t) =>
            t.insert(contactLinksTable).values({
              fromContactId: lea.id,
              toEmail: 'spec-owner@capi.test',
            }),
          )
          await refused(tx, '23514', (t) =>
            t.insert(contactLinksTable).values({
              fromContactId: lea.id,
              toEmail: 'lea@capi.test',
              toUserId: third.id,
              toContactId: lea.id,
              acceptedAt: new Date(),
            }),
          )
          // A link names only its own side's contact.
          await refused(tx, '23503', (t) =>
            t.insert(contactLinksTable).values({
              fromContactId: item.contactId,
              toEmail: 'lea@capi.test',
            }),
          )
        },
      )
    })
  })

  describe('what one notes as owed to the other (#705)', () => {
    /** Sam's own account and bank row, written in Sam's session. */
    async function samRow(
      tx: Tx,
      amountCents: number,
      label = 'CB CINEMA FICTIF',
      bookingDate = '2026-11-28',
    ) {
      const [account] = await tx
        .insert(accountsTable)
        .values({ name: 'Compte de Sam', type: 'checking' })
        .returning()
      const [bankImport] = await tx
        .insert(importsTable)
        .values({
          accountId: account.id,
          source: 'cic_csv',
          fileName: 'releve-sam.csv',
          fileHash: randomUUID(),
          committedAt: new Date('2026-11-30T09:00:00Z'),
        })
        .returning()
      const [row] = await tx
        .insert(transactionsTable)
        .values({
          accountId: account.id,
          importId: bankImport.id,
          bookingDate,
          amountCents,
          rawLabel: label,
          kind: 'expense',
          dedupeHash: randomUUID().replace(/-/g, ''),
        })
        .returning({ id: transactionsTable.id })
      return row.id
    }

    /** Alex notes « Sam a payé pour moi »: his part of a bill. */
    async function alexOwes(f: Fixture, partCents: number, billCents = 2_400) {
      await f.alex.act()
      const [category] = await f.tx
        .select({ id: categoriesTable.id })
        .from(categoriesTable)
        .where(eq(categoriesTable.slug, 'linked_restaurants'))
      await f.alex.owed.createDebt(
        {
          contactId: f.samContact,
          billCents,
          partCents,
          categoryId: category.id,
          bookingDate: '2026-11-28',
        },
        NOW,
      )
      return (await f.alex.owed.contactOwed(f.samContact, NOW)).iOwe.open[0]
    }

    async function samContactOwed(f: Fixture) {
      await f.sam.act()
      const contactId = (await f.sam.owed.listContacts())[0].id
      return f.sam.owed.contactOwed(contactId, NOW)
    }

    it('reaches the other’s « On me doit » with Capi’s guess, and « D’accord » links it', async () => {
      await withFixture(async (f) => {
        await f.link()
        await f.sam.act()
        const cinema = await samRow(f.tx, -2_400)
        await samRow(f.tx, -1_000, 'CB BOULANGERIE FICTIVE')
        await samRow(f.tx, -9_000, 'CB LOIN FICTIF', '2026-11-01')
        const alexItem = await alexOwes(f, 1_200)
        expect(alexItem.shared).toMatchObject({
          notedBy: 'me',
          state: 'new',
          otherName: 'Sam Fictif',
        })

        const before = await samContactOwed(f)
        expect(before.pendingClaims).toMatchObject([
          {
            title: 'Restaurants',
            amountCents: 1_200,
            bookedOn: '2026-11-28',
            state: 'new',
            otherName: 'Spec owner',
            guess: { transactionId: cinema, amountCents: 2_400 },
          },
        ])
        // Too small, or too far: never offered.
        const claimId = before.pendingClaims[0].claimId
        expect(
          (await f.sam.linked.expenses(claimId)).map((e) => e.transactionId),
        ).toEqual([cinema])
        expect(before.owedToMe.totals.openCents).toBe(1_200)
        const summary = await f.sam.owed.summary(NOW)
        expect(summary.owedToMe.contacts).toMatchObject([
          { name: 'Alex', owedCents: 1_200, newCount: 1, linked: true },
        ])

        const share = await f.sam.owed.findReceivable(
          await f.sam.owed.linkPending({
            claimId,
            transactionId: cinema,
          }),
        )
        expect(share).toMatchObject({
          direction: 'owed_to_me',
          amountCents: 1_200,
          shared: { notedBy: 'them', state: 'accepted', title: 'Restaurants' },
        })
        const after = await samContactOwed(f)
        expect(after.pendingClaims).toEqual([])
        expect(after.owedToMe.totals.openCents).toBe(1_200)
        // Sam's spending: his half of the cinema, and his other rows.
        expect(
          (await f.sam.transactions.summary({ month: '2026-11' })).expenseCents,
        ).toBe(-1_200 - 1_000 - 9_000)
        await f.alex.act()
        expect(
          (await f.alex.owed.contactOwed(f.samContact, NOW)).iOwe.open[0]
            .shared,
        ).toMatchObject({ notedBy: 'me', state: 'accepted' })
      })
    })

    it('settles both ways, and only the creditor lets go', async () => {
      await withFixture(async (f) => {
        await f.link()
        await f.sam.act()
        const cinema = await samRow(f.tx, -2_400)
        const alexItem = await alexOwes(f, 1_200)
        const { claimId } = (await samContactOwed(f)).pendingClaims[0]
        const share = await f.sam.owed.findReceivable(
          await f.sam.owed.linkPending({
            claimId,
            transactionId: cinema,
          }),
        )
        // Alex can't let go what he owes.
        await f.alex.act()
        await expect(f.alex.owed.forgive(alexItem.id, {}, NOW)).rejects.toThrow(
          ConflictException,
        )
        // Alex repays 500 in cash: Sam's side shows it.
        await f.alex.owed.linkRepayment(
          {
            items: [{ receivableId: alexItem.id, amountCents: 500 }],
            paidOn: '2026-11-29',
          },
          NOW,
        )
        await f.alex.owed.summary(NOW)
        await f.sam.act()
        await f.sam.owed.summary(NOW)
        expect(await f.sam.owed.findReceivable(share.id)).toMatchObject({
          repaidCents: 500,
          leftCents: 700,
          payments: [{ amountCents: 500, mirrored: true }],
        })
        // Sam lets the rest go: Alex's side follows.
        await f.sam.owed.forgive(share.id, {}, NOW)
        await f.alex.act()
        await f.alex.owed.summary(NOW)
        expect(await f.alex.owed.findReceivable(alexItem.id)).toMatchObject({
          repaidCents: 500,
          forgivenCents: 700,
          leftCents: 0,
        })
      })
    })

    it('follows a new amount, goes back to « à relier » when it no longer fits, and goes when removed', async () => {
      await withFixture(async (f) => {
        await f.link()
        await f.sam.act()
        const cinema = await samRow(f.tx, -2_400)
        const alexItem = await alexOwes(f, 1_200, 5_000)
        const { claimId } = (await samContactOwed(f)).pendingClaims[0]
        const share = await f.sam.owed.findReceivable(
          await f.sam.owed.linkPending({
            claimId,
            transactionId: cinema,
          }),
        )
        // A new amount: asked again, Sam's share follows.
        await f.alex.act()
        await f.alex.owed.updateReceivable(alexItem.id, { amountCents: 1_500 })
        await f.alex.owed.summary(NOW)
        await f.sam.act()
        await f.sam.owed.summary(NOW)
        expect(await f.sam.owed.findReceivable(share.id)).toMatchObject({
          amountCents: 1_500,
          shared: { state: 'new' },
        })
        // More than the cinema: back to « à relier ».
        await f.alex.act()
        await f.alex.owed.updateReceivable(alexItem.id, { amountCents: 3_000 })
        await f.alex.owed.summary(NOW)
        const back = await samContactOwed(f)
        expect(back.pendingClaims).toMatchObject([
          { claimId, amountCents: 3_000, guess: null },
        ])
        expect(back.owedToMe.open).toEqual([])
        // Sam unlinking his share by hand does the same.
        await f.alex.act()
        await f.alex.owed.updateReceivable(alexItem.id, { amountCents: 1_200 })
        await f.alex.owed.summary(NOW)
        await f.sam.act()
        const again = await f.sam.owed.findReceivable(
          await f.sam.owed.linkPending({
            claimId,
            transactionId: cinema,
          }),
        )
        await f.sam.owed.deleteReceivable(again.id)
        expect((await samContactOwed(f)).pendingClaims).toHaveLength(1)
        // Alex removes it: gone on Sam's side.
        await f.alex.act()
        await f.alex.owed.deleteReceivable(alexItem.id)
        expect((await samContactOwed(f)).pendingClaims).toEqual([])
        await f.sam.act()
        expect(await f.tx.select().from(sharedClaimsTable)).toEqual([])
      })
    })

    it('keeps each side to its own columns, and the other’s rows private', async () => {
      await withFixture(async (f) => {
        await f.link()
        await f.sam.act()
        const cinema = await samRow(f.tx, -2_400)
        const alexItem = await alexOwes(f, 1_200)
        const { claimId } = (await samContactOwed(f)).pendingClaims[0]
        const [claim] = await f.tx
          .select()
          .from(sharedClaimsTable)
          .where(eq(sharedClaimsTable.id, claimId))
        expect(claim).toMatchObject({
          notedBy: 'debtor',
          fromReceivableId: null,
        })
        // Sam reads none of Alex's rows: his expense, his part.
        expect(
          await f.tx
            .select()
            .from(receivablesTable)
            .where(eq(receivablesTable.id, alexItem.id)),
        ).toEqual([])
        expect(
          await f.tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.id, alexItem.transactionId)),
        ).toEqual([])
        // Sam can't change what Alex noted, nor write Alex's side.
        await refused(f.tx, '23514', (t) =>
          t
            .update(sharedClaimsTable)
            .set({ amountCents: 1 })
            .where(eq(sharedClaimsTable.id, claimId)),
        )
        await refused(f.tx, '23514', (t) =>
          t
            .update(sharedClaimsTable)
            .set({ toRepaidCents: 100 })
            .where(eq(sharedClaimsTable.id, claimId)),
        )
        // Sam can't note a debt in Alex's name.
        await refused(f.tx, '23514', (t) =>
          t.insert(sharedClaimsTable).values({
            linkId: claim.linkId,
            notedBy: 'debtor',
            fromUserId: f.sam.id,
            toUserId: f.alex.id,
            title: 'X',
            bookedOn: '2026-11-28',
            amountCents: 100,
          }),
        )
        // Sam's share keeps the claim's amount.
        const share = await f.sam.owed.findReceivable(
          await f.sam.owed.linkPending({
            claimId,
            transactionId: cinema,
          }),
        )
        await refused(f.tx, '23514', (t) =>
          t
            .update(receivablesTable)
            .set({ amountCents: 100 })
            .where(eq(receivablesTable.id, share.id)),
        )
        // Alex can't answer for Sam, nor write Sam's side.
        await f.alex.act()
        await refused(f.tx, '23514', (t) =>
          t
            .update(sharedClaimsTable)
            .set({ state: 'disputed', disputeNote: 'Non' })
            .where(eq(sharedClaimsTable.id, claimId)),
        )
        await refused(f.tx, '23514', (t) =>
          t
            .update(sharedClaimsTable)
            .set({ fromForgivenCents: 100 })
            .where(eq(sharedClaimsTable.id, claimId)),
        )
        // Alex never reads Sam's expense or share.
        expect(
          await f.tx
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.id, cinema)),
        ).toEqual([])
        expect(
          await f.tx
            .select()
            .from(receivablesTable)
            .where(eq(receivablesTable.id, share.id)),
        ).toEqual([])
        // Nor can he guess on Sam's behalf.
        await expect(f.alex.linked.expenses(claimId)).rejects.toThrow(
          NotFoundException,
        )
      })
    })
  })
  describe('under the link’s own key (ADR 0011 B6, #750)', () => {
    beforeAll(() => setUserTextEncryption(true))
    afterAll(() => setUserTextEncryption(undefined))

    /** Sam's single item, read in Sam's request with `keys`. */
    async function samView(
      f: Fixture,
      keys: SpecKeys,
      options: { locked?: boolean } = {},
    ) {
      return asSpecRequest(
        f.tx,
        keys,
        async () => {
          const summary = await f.sam.owed.summary(NOW)
          const row = summary.iOwe.contacts.find((c) => c.name === 'Alex')!
          return (await f.sam.owed.contactOwed(row.contactId, NOW)).iOwe.open[0]
        },
        options,
      )
    }

    /** Every stored value of the claims and the keys, as a dump shows them. */
    async function dump(tx: Tx) {
      return asTableOwner(tx, async () => {
        const claims = await tx.execute<Record<string, unknown>>(
          sql`select id, title, dispute_note from shared_claims`,
        )
        const copies = await tx.execute<Record<string, unknown>>(
          sql`select link_id, member_user_id, wrapped_key from shared_object_keys`,
        )
        return { claims: [...claims], copies: [...copies] }
      })
    }

    it('lets both members read a claim, a third user and a dump neither', async () => {
      await withFixture(async (f) => {
        const { tx, alex, sam, samContact, alexRow, link } = f
        const alexKeys = await giveSpecKeys(tx, alex.id)
        const samKeys = await giveSpecKeys(tx, sam.id)
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        await link()
        // Alex's next request makes the link's key, sealed to both, and
        // shares the claim under it.
        await asSpecRequest(tx, alexKeys, () => alex.owed.summary(NOW))
        const item = await samView(f, samKeys)
        expect(item).toMatchObject({
          label: 'Restaurants',
          shared: { notedBy: 'them', state: 'new' },
        })
        await asSpecRequest(tx, samKeys, () =>
          sam.linked.dispute(item.id, 'Déjà payé'),
        )
        const alexItem = await asSpecRequest(
          tx,
          alexKeys,
          async () =>
            (await alex.owed.contactOwed(samContact, NOW)).owedToMe.open[0],
        )
        expect(alexItem.shared).toMatchObject({
          state: 'disputed',
          disputeNote: 'Déjà payé',
        })
        await asSpecRequest(tx, alexKeys, () =>
          alex.linked.setTitle(alexItem.id, 'Pizzas'),
        )
        expect((await samView(f, samKeys)).shared).toMatchObject({
          title: 'Pizzas',
        })

        // A dump: a key per member, sealed; no title, no word.
        const raw = await dump(tx)
        expect(raw.copies).toHaveLength(2)
        for (const copy of raw.copies) {
          expect(String(copy.wrapped_key)).toMatch(/^sw:v1:/)
        }
        expect(String(raw.claims[0].title)).toMatch(/^sk:v1:/)
        expect(JSON.stringify(raw)).not.toMatch(/Pizzas|Restaurants|Déjà/)

        // A third user, even with keys of their own, reads nothing.
        const [third] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'tiers-cle@capi.test',
            name: 'Tiers',
          })
          .returning({ id: usersTable.id })
        const thirdKeys = await giveSpecKeys(tx, third.id)
        await asSpecRequest(tx, thirdKeys, async () => {
          expect(await tx.select().from(sharedClaimsTable)).toEqual([])
          expect(await tx.select().from(sharedObjectKeysTable)).toEqual([])
        })

        // A session that could not open Sam's key reads « Verrouillé »
        // and cannot write a word.
        const locked = await samView(f, samKeys, { locked: true })
        expect(locked.shared).toMatchObject({ title: LOCKED_TEXT })
        await expect(
          asSpecRequest(tx, samKeys, () => sam.linked.dispute(item.id, 'Non'), {
            locked: true,
          }),
        ).rejects.toThrow(TextLockedError)

        // Unlinking destroys both copies with the link.
        await asSpecRequest(tx, samKeys, async () => {
          const samContactId = (await sam.owed.listContacts())[0].id
          await sam.linked.unlink(samContactId)
        })
        expect((await dump(tx)).copies).toEqual([])
      })
    })

    it('moves what each member wrote before the key under it', async () => {
      await withFixture(async (f) => {
        const { tx, alex, sam, samContact, alexRow, link, samItem } = f
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        await link()
        // Before anyone has keys: clear title, the word on the server's key.
        const before = await samItem()
        await sam.linked.dispute(before.id, 'Déjà payé')
        const [clear] = (await dump(tx)).claims
        expect(clear.title).toBe('Restaurants')
        expect(String(clear.dispute_note)).toMatch(/^enc:v1:/)

        const alexKeys = await giveSpecKeys(tx, alex.id)
        // Sam has no key pair yet: no key for the link.
        await asSpecRequest(tx, alexKeys, () => alex.owed.summary(NOW))
        expect((await dump(tx)).copies).toEqual([])

        const samKeys = await giveSpecKeys(tx, sam.id)
        await asSpecRequest(tx, alexKeys, () => alex.owed.summary(NOW))
        let [row] = (await dump(tx)).claims
        // Alex moved his title; Sam's word waits for Sam.
        expect(String(row.title)).toMatch(/^sk:v1:/)
        expect(String(row.dispute_note)).toMatch(/^enc:v1:/)
        expect((await samView(f, samKeys)).shared).toMatchObject({
          title: 'Restaurants',
          disputeNote: 'Déjà payé',
        })
        ;[row] = (await dump(tx)).claims
        expect(String(row.dispute_note)).toMatch(/^sk:v1:/)
        // The job that writes a notification reads neither, nor fails: its
        // email keeps the day and the amounts.
        await sam.act()
        expect(await claimsOf(tx as never, [String(row.id)])).toMatchObject([
          { title: '', disputeNote: null, remainingCents: 4_500 },
        ])

        // Sam's keys made anew (a reset without the recovery key): Alex
        // seals the link's key to the new ones, the texts stay readable.
        await asTableOwner(tx, () =>
          tx.delete(userKeysTable).where(eq(userKeysTable.userId, sam.id)),
        )
        const newSamKeys = await giveSpecKeys(tx, sam.id)
        expect((await samView(f, newSamKeys)).shared).toMatchObject({
          title: LOCKED_TEXT,
        })
        await asSpecRequest(tx, alexKeys, () => alex.owed.summary(NOW))
        expect((await samView(f, newSamKeys)).shared).toMatchObject({
          title: 'Restaurants',
          disputeNote: 'Déjà payé',
        })
      })
    })

    it('refuses clear text once keyed, a key for someone else, and a forged value', async () => {
      await withFixture(async (f) => {
        const { tx, alex, sam, samContact, alexRow, link } = f
        const alexKeys = await giveSpecKeys(tx, alex.id)
        const samKeys = await giveSpecKeys(tx, sam.id)
        const dinner = await alexRow(-9_000)
        await alex.act()
        await alex.owed.createShares({
          transactionId: dinner,
          shares: [{ contactId: samContact, amountCents: 4_500 }],
        })
        await link()
        await asSpecRequest(tx, alexKeys, () => alex.owed.summary(NOW))
        const [claim] = await tx
          .select({
            id: sharedClaimsTable.id,
            linkId: sharedClaimsTable.linkId,
          })
          .from(sharedClaimsTable)
        await refused(tx, '23514', (t) =>
          t.execute(
            sql`update shared_claims set title = 'En clair' where id = ${claim.id}`,
          ),
        )
        await refused(tx, '23514', (t) =>
          t.execute(
            sql`update shared_claims set title = ${`sk:v1:${randomUUID()}:AAAA:AAAA`} where id = ${claim.id}`,
          ),
        )
        // Typed text that looks like a sealed value never passes as one.
        await expect(
          asSpecRequest(tx, alexKeys, () =>
            alex.linked.setTitle(
              claim.id,
              `sk:v1:${claim.linkId}:AAAAAAAAAAAAAAAA:AAAAAAAAAAAAAAAAAAAAAAAA`,
            ),
          ),
        ).rejects.toThrow()
        // A copy goes to a member only, sealed to their current key.
        const [third] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'tiers-cle@capi.test',
            name: 'Tiers',
          })
          .returning({ id: usersTable.id })
        const thirdKeys = await giveSpecKeys(tx, third.id)
        await setOwner(tx, alex.id)
        await refused(tx, '23514', (t) =>
          t.insert(sharedObjectKeysTable).values({
            linkId: claim.linkId,
            memberUserId: third.id,
            publicKey: thirdKeys.publicKey,
            wrappedKey: 'sw:v1:x',
          }),
        )
        await refused(tx, '23514', (t) =>
          t
            .update(sharedObjectKeysTable)
            .set({ publicKey: thirdKeys.publicKey })
            .where(eq(sharedObjectKeysTable.memberUserId, sam.id)),
        )
        expect(samKeys.publicKey).not.toBe(thirdKeys.publicKey)
      })
    })
  })
})
