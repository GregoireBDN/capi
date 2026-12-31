import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  contactsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import { LinkedService } from './linked/linked.service'
import { TransferOptionsController } from './transfer-options.controller'

/** A row of a statement not written yet (#1833). Synthetic data only. */
describe.skipIf(!process.env.DATABASE_URL)(
  'Transfer options (database)',
  () => {
    let client: postgres.Sql

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
    })
    afterAll(async () => {
      await client.end()
    })

    it('lists what an amount can repay, the other way for money out', async () => {
      const stop = new Error('rollback')
      await drizzle(client, { schema })
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const [account] = await tx
            .insert(accountsTable)
            .values({ name: 'Options checking', type: 'checking' })
            .returning()
          const [camille, sam] = await tx
            .insert(contactsTable)
            .values([{ name: 'Camille' }, { name: 'Sam' }])
            .returning()
          const [dinner] = await tx
            .insert(transactionsTable)
            .values({
              accountId: account.id,
              bookingDate: '2026-09-20',
              amountCents: -9_000,
              rawLabel: 'DINER FICTIF',
              kind: 'expense',
              manual: true,
              dedupeHash: `manual:${randomUUID()}`,
            })
            .returning()
          const [ofCamille] = await tx
            .insert(receivablesTable)
            .values([
              {
                direction: 'owed_to_me',
                transactionId: dinner.id,
                contactId: camille.id,
                amountCents: 5_000,
              },
              {
                direction: 'owed_to_me',
                transactionId: dinner.id,
                contactId: sam.id,
                amountCents: 2_000,
              },
            ])
            .returning()
          const database = { db: tx } as never
          const controller = new TransferOptionsController(
            database,
            new LinkedService(database),
          )

          const most = await controller.options({ amountCents: 5_000 })
          expect(most).toMatchObject({
            direction: 'owed_to_me',
            contactId: camille.id,
            exact: true,
            suggestion: [{ receivableId: ofCamille.id, amountCents: 5_000 }],
          })
          expect(most.contacts.map(({ name }) => name)).toEqual([
            'Camille',
            'Sam',
          ])
          const chosen = await controller.options({
            amountCents: 5_000,
            contactId: sam.id,
          })
          expect(chosen).toMatchObject({ contactId: sam.id, exact: false })
          expect(
            await controller.options({ amountCents: -5_000 }),
          ).toMatchObject({
            direction: 'i_owe',
            contacts: [],
            contactId: null,
            items: [],
          })
          throw stop
        })
        .catch((error: unknown) => {
          if (error !== stop) throw error
        })
    })
  },
)
