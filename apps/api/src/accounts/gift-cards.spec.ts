import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  balanceSnapshotsTable,
  categoriesTable,
  type InsertTransaction,
  transactionsTable,
} from '#/database/schema'
import { AccountsService } from './accounts.service'
import { addDays, parisToday } from '#/common/calendar'
import { seedDefaultCategories } from '#/database/default-categories/seed-default-categories'
import { closeExpiredGiftCards } from './gift-cards'

/**
 * Gift cards (#941) against the migrated database: the credit made at
 * creation, the database rules (one-off credit, never overspent, closed at
 * zero, no typed balance) and the expiry run. Rolled back; synthetic data.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-20T10:00:00Z')

describe.skipIf(!process.env.DATABASE_URL)('Gift cards (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(
    fn: (f: { tx: Tx; service: AccountsService }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        await seedDefaultCategories(tx, await asSpecOwner(tx))
        await fn({ tx, service: new AccountsService({ db: tx } as never) })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  let hash = 0
  function payment(
    accountId: string,
    overrides: Partial<InsertTransaction> = {},
  ): InsertTransaction {
    hash++
    return {
      accountId,
      bookingDate: '2026-12-20',
      amountCents: -5_000,
      rawLabel: 'Achat test',
      kind: 'expense',
      manual: true,
      dedupeHash: `manual:gift-card-spec-${hash}`,
      ...overrides,
    }
  }

  const card = (service: AccountsService, expiresOn?: string) =>
    service.create(
      {
        name: 'Carte test',
        type: 'gift_card',
        institution: 'Émetteur test',
        balanceCents: 20_000,
        ...(expiresOn && { expiresOn }),
      },
      NOW,
    )

  it('is created with its amount as a one-off credit in « Cartes cadeaux »', async () => {
    await inRollback(async ({ tx, service }) => {
      const created = await card(service, '2027-03-31')
      expect(created).toMatchObject({
        type: 'gift_card',
        balanceCents: 20_000,
        creditCents: 20_000,
        expiresOn: '2027-03-31',
        archivedAt: null,
      })
      const rows = await tx
        .select({
          amountCents: transactionsTable.amountCents,
          kind: transactionsTable.kind,
          isOneOff: transactionsTable.isOneOff,
          bookingDate: transactionsTable.bookingDate,
          slug: categoriesTable.slug,
        })
        .from(transactionsTable)
        .leftJoin(
          categoriesTable,
          eq(categoriesTable.id, transactionsTable.categoryId),
        )
        .where(eq(transactionsTable.accountId, created.id))
      expect(rows).toEqual([
        {
          amountCents: 20_000,
          kind: 'income',
          isOneOff: true,
          bookingDate: '2026-12-20',
          slug: 'gift_cards',
        },
      ])
    })
  })

  it('has no balance, never a missing one, at a day before its credit', async () => {
    await inRollback(async ({ service }) => {
      const created = await card(service)
      const before = await service.list({ asOf: '2026-11-30' })
      const listed = before.find((account) => account.id === created.id)
      // `null`, so a month-end net worth skips it (a missing balance made it NaN).
      expect(listed?.balanceCents).toBeNull()
    })
  })

  it('refuses a card without amount, a past expiry, or an expiry on another account', async () => {
    await inRollback(async ({ service }) => {
      await expect(
        service.create({ name: 'Carte', type: 'gift_card' }, NOW),
      ).rejects.toThrow(/amount/)
      await expect(card(service, '2026-12-19')).rejects.toThrow(/expiry/)
      await expect(
        service.create(
          { name: 'Courant', type: 'checking', expiresOn: '2027-01-01' },
          NOW,
        ),
      ).rejects.toThrow(/gift card/)
    })
  })

  it('makes every credit on a card one-off (database)', async () => {
    await inRollback(async ({ tx, service }) => {
      const created = await card(service)
      const [row] = await tx
        .insert(transactionsTable)
        .values(
          payment(created.id, {
            amountCents: 1_000,
            kind: 'income',
            isOneOff: false,
          }),
        )
        .returning({ isOneOff: transactionsTable.isOneOff })
      expect(row.isOneOff).toBe(true)
    })
  })

  it('refuses spending more than what is left (database)', async () => {
    await inRollback(async ({ tx, service }) => {
      const created = await card(service)
      await expect(
        tx
          .insert(transactionsTable)
          .values(payment(created.id, { amountCents: -20_001 })),
      ).rejects.toMatchObject({
        cause: { constraint_name: 'transactions_gift_card_balance' },
      })
    })
  })

  it('closes the card once nothing is left (database)', async () => {
    await inRollback(async ({ tx, service }) => {
      const created = await card(service)
      await tx.insert(transactionsTable).values(payment(created.id))
      expect((await service.findOne(created.id)).archivedAt).toBeNull()
      await tx
        .insert(transactionsTable)
        .values(payment(created.id, { amountCents: -15_000 }))
      expect((await service.findOne(created.id)).archivedAt).not.toBeNull()
    })
  })

  it('refuses a typed balance on a card (database)', async () => {
    await inRollback(async ({ tx, service }) => {
      const created = await card(service)
      await expect(
        tx.insert(balanceSnapshotsTable).values({
          accountId: created.id,
          date: '2026-12-20',
          valueCents: 100,
        }),
      ).rejects.toMatchObject({
        cause: { constraint_name: 'balance_snapshots_not_gift_card' },
      })
    })
  })

  it('refuses an expiry date on another account (database)', async () => {
    await inRollback(async ({ tx, service }) => {
      const checking = await service.create(
        { name: 'Courant', type: 'checking' },
        NOW,
      )
      await expect(
        tx
          .update(accountsTable)
          .set({ expiresOn: '2027-01-01' })
          .where(eq(accountsTable.id, checking.id)),
      ).rejects.toMatchObject({
        cause: { constraint_name: 'accounts_expires_on_gift_card' },
      })
    })
  })

  it('writes off what is left the day after expiry and closes the card', async () => {
    await inRollback(async ({ tx, service }) => {
      // Real days: a balance never counts a row dated after today.
      const today = parisToday()
      const lastDay = addDays(today, -1)
      const make = async () => {
        const made = await service.create({
          name: 'Carte test',
          type: 'gift_card',
          balanceCents: 20_000,
        })
        await tx
          .update(accountsTable)
          .set({ expiresOn: lastDay })
          .where(eq(accountsTable.id, made.id))
        return made
      }
      const expired = await make()
      const empty = await make()
      const current = await card(service)
      await tx
        .update(accountsTable)
        .set({ expiresOn: today })
        .where(eq(accountsTable.id, current.id))
      await tx
        .insert(transactionsTable)
        .values(payment(expired.id, { bookingDate: lastDay }))
      await tx
        .insert(transactionsTable)
        .values(
          payment(empty.id, { amountCents: -20_000, bookingDate: lastDay }),
        )

      expect(await closeExpiredGiftCards(tx as never, today)).toBe(1)

      const after = await service.findOne(expired.id)
      expect(after).toMatchObject({ balanceCents: 0 })
      expect(after.archivedAt).not.toBeNull()
      const [lost] = await tx
        .select({
          amountCents: transactionsTable.amountCents,
          bookingDate: transactionsTable.bookingDate,
          isOneOff: transactionsTable.isOneOff,
          slug: categoriesTable.slug,
        })
        .from(transactionsTable)
        .innerJoin(
          categoriesTable,
          eq(categoriesTable.id, transactionsTable.categoryId),
        )
        .where(eq(categoriesTable.slug, 'gift_card_lost'))
      expect(lost).toEqual({
        amountCents: -15_000,
        bookingDate: today,
        isOneOff: true,
        slug: 'gift_card_lost',
      })
      expect((await service.findOne(current.id)).archivedAt).toBeNull()
    })
  })
})
