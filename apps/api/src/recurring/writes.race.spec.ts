import '#/load-env'
import { randomUUID } from 'node:crypto'
import { HttpException } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  categoriesTable,
  contactLinksTable,
  contactsTable,
  recurringItemsTable,
  sharedClaimsTable,
  transactionsTable,
} from '#/database/schema'
import type { NotificationsService } from '#/notifications/notifications.service'
import { RepaymentRequestsService } from '#/owed/linked/repayment-requests.service'
import { bankRows } from '#/transactions/testing/bank-rows'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import type { UpdateRecurringItemDto } from './dto/recurring.dto'
import { RecurringService } from './recurring.service'

/**
 * Requests of one user at the same moment (#1748), each in a transaction of
 * its own like the API's: a refusal is a 4xx, never a database error (500).
 * Rows two transactions see must be committed: two users of this spec only,
 * deleted at the end, in the `races` project that runs alone. Synthetic data.
 */
describe.skipIf(!process.env.DATABASE_URL)('writes at once (#1748)', () => {
  const database = new DatabaseService()
  const recurring = new RecurringService(database)
  const requests = new RepaymentRequestsService(
    database,
    {} as NotificationsService,
  )
  const alex = randomUUID()
  const sam = randomUUID()
  let accountId: string

  const as = <T>(owner: string, fn: () => Promise<T>) =>
    database.asOwner(owner, fn)

  beforeAll(async () => {
    await database.db.insert(usersTable).values(
      [alex, sam].map((id) => ({
        id,
        email: `${id}@capi.test`,
        name: 'Spec race',
        ...acceptedTerms(),
      })),
    )
    accountId = await as(alex, async () => {
      const [account] = await database.db
        .insert(accountsTable)
        .values({ name: 'Race', type: 'checking' })
        .returning()
      return account.id
    })
  })

  afterAll(async () => {
    for (const id of [alex, sam])
      await as(id, () =>
        database.db.delete(usersTable).where(eq(usersTable.id, id)),
      )
    await database.onModuleDestroy()
  })

  /** Two charges of a merchant nobody follows yet. */
  const charges = (merchant: string) =>
    as(alex, async () => {
      const rows = await database.db
        .insert(transactionsTable)
        .values(
          await bankRows(
            database.db,
            ['2026-10-05', '2026-11-05'].map((bookingDate) => ({
              accountId,
              bookingDate,
              amountCents: -1299,
              rawLabel: `PRLV SEPA ${merchant}`,
              merchant,
              kind: 'expense' as const,
              dedupeHash: randomUUID(),
            })),
          ),
        )
        .returning({ id: transactionsTable.id })
      return rows.map((row) => row.id)
    })

  /** The answers that would be a 500. */
  const faults = (results: PromiseSettledResult<unknown>[]) =>
    results.flatMap((result) =>
      result.status === 'rejected' && !(result.reason instanceof HttpException)
        ? [(result.reason as { cause?: unknown }).cause ?? result.reason]
        : [],
    )

  it('follows two charges of one merchant as one subscription', async () => {
    const ids = await charges('STREAMRACE')
    const results = await Promise.allSettled(
      ids.map((transactionId) =>
        as(alex, () =>
          recurring.followTransaction(
            { transactionId, cadence: 'monthly' },
            '2026-11-20',
          ),
        ),
      ),
    )
    expect(faults(results)).toEqual([])
    const items = results.map((r) => r.status === 'fulfilled' && r.value.itemId)
    expect(new Set(items).size).toBe(1)
  })

  it('decides each change of a subscription on what the one before left', async () => {
    const [transactionId] = await charges('GYMRACE')
    const { itemId } = await as(alex, () =>
      recurring.followTransaction(
        { transactionId, cadence: 'monthly' },
        '2026-11-20',
      ),
    )
    const changes: UpdateRecurringItemDto[] = [
      { termMonths: 12 },
      { creditCents: 500 },
      { amountCents: 900 },
      { status: 'dismissed' },
      { termMonths: 12 },
      { endedOn: '2026-12-01' },
      { creditCents: 700 },
      { status: 'confirmed' },
    ]
    const results = await Promise.allSettled(
      changes.map((dto) =>
        as(alex, () => recurring.update(itemId, dto, '2026-11-20')),
      ),
    )
    expect(faults(results)).toEqual([])
  })

  it('answers 400 or files it when the category is deleted meanwhile', async () => {
    const [transactionId] = await charges('BOXRACE')
    const { itemId, categoryId } = await as(alex, async () => {
      const followed = await recurring.followTransaction(
        { transactionId, cadence: 'monthly' },
        '2026-11-20',
      )
      const [category] = await database.db
        .insert(categoriesTable)
        .values({ slug: 'race_box', name: 'Race', kind: 'expense' })
        .returning()
      return { itemId: followed.itemId, categoryId: category.id }
    })
    const results = await Promise.allSettled([
      as(alex, () =>
        database.db
          .delete(categoriesTable)
          .where(eq(categoriesTable.id, categoryId)),
      ),
      ...Array.from({ length: 4 }, () =>
        as(alex, () => recurring.update(itemId, { categoryId }, '2026-11-20')),
      ),
    ])
    expect(faults(results)).toEqual([])
    const [item] = await as(alex, () =>
      database.db
        .select({ categoryId: recurringItemsTable.categoryId })
        .from(recurringItemsTable)
        .where(eq(recurringItemsTable.id, itemId)),
    )
    expect(item.categoryId).toBeNull()
  })

  it('asks a person to repay once, and answers 429 to the second tap', async () => {
    const contactId = await as(alex, async () => {
      const [contact] = await database.db
        .insert(contactsTable)
        .values({ name: 'Sam' })
        .returning()
      await database.db
        .insert(contactLinksTable)
        .values({ fromContactId: contact.id, toEmail: `${sam}@capi.test` })
      return contact.id
    })
    const linkId = await as(sam, async () => {
      const [contact] = await database.db
        .insert(contactsTable)
        .values({ name: 'Alex' })
        .returning()
      const [link] = await database.db
        .update(contactLinksTable)
        .set({
          toUserId: sam,
          toContactId: contact.id,
          acceptedAt: new Date(),
        })
        .where(eq(contactLinksTable.fromContactId, contactId))
        .returning()
      return link.id
    })
    await as(alex, () =>
      database.db.insert(sharedClaimsTable).values({
        linkId,
        toUserId: sam,
        title: 'Restaurant',
        bookedOn: '2026-11-21',
        amountCents: 2202,
      }),
    )
    const results = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        as(alex, () => requests.request(contactId)),
      ),
    )
    expect(faults(results)).toEqual([])
    const statuses = results.map((r) =>
      r.status === 'fulfilled' ? 200 : (r.reason as HttpException).getStatus(),
    )
    expect(statuses.sort()).toEqual([200, 429, 429, 429])
  })
})
