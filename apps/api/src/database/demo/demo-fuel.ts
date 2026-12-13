import { and, asc, eq, gte, isNotNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addMonths } from '#/common/calendar'
import { expectedNameCopies } from '#/database/name-copies'
import type * as schema from '#/database/schema'
import {
  carsTable,
  categoriesTable,
  fuelFillCarsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  fuelTripsTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'

type DemoDb = PostgresJsDatabase<typeof schema>

/** The fills' categorization rules. */
export const FUEL_RULES = [
  { pattern: 'ESSO', slug: 'fuel', merchant: 'Esso' },
  { pattern: 'TOTALENERGIES', slug: 'fuel', merchant: 'TotalEnergies' },
] as const

/**
 * Every category, after adding a « Carburant » of the owner's own (#963):
 * the default categories have none.
 */
export async function withFuelCategory(db: DemoDb) {
  await db
    .insert(categoriesTable)
    .values({ slug: 'fuel', name: 'Carburant', kind: 'expense', icon: 'fuel' })
  return db.select().from(categoriesTable)
}

/**
 * Two fuel fills a month, no random draws (#963): the big car at Esso on the
 * 9th, the small one at TotalEnergies on the 22nd, paid by card.
 */
export function fuelFills(month: string, index: number) {
  const fill = (day: string, merchant: string, amountCents: number) => {
    const date = `${month.slice(0, 7)}-${day}`
    const ddmm = `${day}${month.slice(5, 7)}`
    return {
      bookingDate: date,
      amountCents,
      rawLabel: `PAIEMENT CB ${ddmm} ${merchant} CARTE 4242`,
    }
  }
  return [
    fill('09', 'ESSO EXPRESS', -(7_000 + (index % 3) * 350)),
    fill('22', 'TOTALENERGIES', -(4_200 + (index % 2) * 300)),
  ]
}

/**
 * Fuel shared with Camille (the contact the rent is shared with), « Chacun
 * sa voiture », from the month that share starts: she drives the Clio
 * (TotalEnergies fills), the owner the Scénic (Esso fills), and he took her
 * car once last month. Rows only: the database folder never calls a domain
 * service, so `FuelMonthsJob` writes the months over when the API starts
 * (until then her page shows them « en cours »). Synthetic names and amounts.
 */
export async function seedFuel(db: DemoDb, dataUntil: string): Promise<void> {
  const [rent] = await db
    .select({
      contactId: recurringItemsTable.shareContactId,
      from: recurringItemsTable.shareFrom,
    })
    .from(recurringItemsTable)
    .where(isNotNull(recurringItemsTable.shareContactId))
    .orderBy(asc(recurringItemsTable.shareFrom))
    .limit(1)
  const [fuel] = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .where(eq(categoriesTable.slug, 'fuel'))
  if (!rent?.contactId || !rent.from || !fuel) return
  const startsOn = `${rent.from.slice(0, 7)}-01`
  const copies = expectedNameCopies('Essence')
  const [share] = await db
    .insert(fuelSharesTable)
    .values({
      contactId: rent.contactId,
      mode: 'own_car',
      startsOn,
      debtRawLabel: copies.expectedRawLabel,
      debtMerchant: copies.expectedMerchant,
    })
    .returning({ id: fuelSharesTable.id })
  await db
    .insert(fuelShareCategoriesTable)
    .values({ shareId: share.id, categoryId: fuel.id })
  const [clio, scenic] = await db
    .insert(carsTable)
    .values([
      { shareId: share.id, name: 'Clio', driver: 'contact', costPerKm: 65 },
      { shareId: share.id, name: 'Scénic', driver: 'me', costPerKm: 90 },
    ])
    .returning({ id: carsTable.id })

  const fills = await db
    .select({ id: transactionsTable.id, rawLabel: transactionsTable.rawLabel })
    .from(transactionsTable)
    .where(
      and(
        eq(transactionsTable.categoryId, fuel.id),
        gte(transactionsTable.bookingDate, startsOn),
      ),
    )
  if (fills.length > 0) {
    await db.insert(fuelFillCarsTable).values(
      fills.map((fill) => ({
        transactionId: fill.id,
        carId: fill.rawLabel.includes('ESSO') ? scenic.id : clio.id,
      })),
    )
  }
  const lastMonth = addMonths(`${dataUntil.slice(0, 7)}-01`, -1)
  await db.insert(fuelTripsTable).values({
    shareId: share.id,
    carId: clio.id,
    tripOn: `${lastMonth.slice(0, 7)}-15`,
    km: 120,
  })
}
