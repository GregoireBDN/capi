import { asSpecOwner } from '#/database/testing/spec-owner'
import { and, eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  contactsTable,
  importsTable,
  receivablesTable,
  transactionsTable,
} from '#/database/schema'
import { LinkedService } from '#/owed'
import { FuelService } from '../fuel.service'
import { OdometerService } from '../odometer/odometer.service'
import { PerKmService } from '../per-km.service'

/**
 * The fuel specs' fixture (#963, #964): an account, fuel / food / salary
 * categories and a contact, in a transaction rolled back at the end.
 * Synthetic names and amounts only.
 */

export type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
/** 12 December 2026, Europe/Paris: November is over. */
export const NOW = new Date('2026-12-12T10:00:00Z')

export interface Fixture {
  tx: Tx
  fuel: FuelService
  perKm: PerKmService
  odometer: OdometerService
  /** The month ends due now, written; how many. */
  monthEnds: () => Promise<number>
  fuelCategory: string
  food: string
  salary: string
  contactId: string
  /** A bank row on the account, its id. */
  row: (
    date: string,
    amountCents: number,
    categoryId: string,
  ) => Promise<string>
  /** The fuel receivables of the contact, oldest first. */
  fuelReceivables: () => Promise<
    { direction: string; amountCents: number; transactionId: string }[]
  >
  refused: (statement: () => Promise<unknown>) => Promise<string>
}

export async function withFuelFixture(
  db: Db,
  fn: (f: Fixture) => Promise<void>,
) {
  await db
    .transaction(async (tx) => {
      await asSpecOwner(tx)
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
          committedAt: new Date('2026-12-01T09:00:00Z'),
        })
        .returning()
      const [fuelCategory, food, salary] = await tx
        .insert(categoriesTable)
        .values([
          { slug: 'fuel_spec_fuel', name: 'Carburant', kind: 'expense' },
          { slug: 'fuel_spec_food', name: 'Courses', kind: 'expense' },
          { slug: 'fuel_spec_salary', name: 'Salaire', kind: 'income' },
        ])
        .returning()
      const [contact] = await tx
        .insert(contactsTable)
        .values({ name: 'Camille Fictive' })
        .returning()
      const database = { db: tx } as never
      const linked = new LinkedService(database)
      const fuel = new FuelService(database, linked)
      const perKm = new PerKmService(database, fuel)
      const row = async (
        date: string,
        amountCents: number,
        categoryId: string,
      ) => {
        const [kind] = await tx
          .select({ kind: categoriesTable.kind })
          .from(categoriesTable)
          .where(eq(categoriesTable.id, categoryId))
        const [inserted] = await tx
          .insert(transactionsTable)
          .values({
            accountId: account.id,
            importId: bankImport.id,
            bookingDate: date,
            amountCents,
            rawLabel: 'STATION FICTIVE',
            kind: kind.kind,
            categoryId,
            dedupeHash: randomUUID().replace(/-/g, ''),
          })
          .returning({ id: transactionsTable.id })
        return inserted.id
      }
      await fn({
        tx,
        fuel,
        perKm,
        odometer: new OdometerService(database),
        monthEnds: () =>
          tx.transaction((inner) => fuel.writeMonthEnds(inner, NOW)),
        fuelCategory: fuelCategory.id,
        food: food.id,
        salary: salary.id,
        contactId: contact.id,
        row,
        fuelReceivables: () =>
          tx
            .select({
              direction: receivablesTable.direction,
              amountCents: receivablesTable.amountCents,
              transactionId: receivablesTable.transactionId,
            })
            .from(receivablesTable)
            .where(
              and(
                eq(receivablesTable.contactId, contact.id),
                eq(receivablesTable.origin, 'fuel'),
              ),
            ),
        refused: async (statement) => {
          try {
            await tx.transaction(async () => {
              await statement()
            })
          } catch (error) {
            const cause = (error as { cause?: { message?: string } }).cause
            return cause?.message ?? (error as Error).message
          }
          throw new Error('expected the database to refuse it')
        },
      })
      throw ROLLBACK
    })
    .catch((error) => {
      if (error !== ROLLBACK) throw error
    })
}
