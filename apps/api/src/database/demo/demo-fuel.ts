import { FAMILY_COLORS } from '@capi/shared/palette'
import { and, asc, eq, gte, isNotNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { addMonths } from '#/common/calendar'
import { expectedNameCopies } from '#/database/name-copies'
import type * as schema from '#/database/schema'
import {
  carsTable,
  categoriesTable,
  fuelAwayMonthsTable,
  fuelFillCarsTable,
  fuelHabitsTable,
  fuelOdometerReadingsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  fuelTripExtrasTable,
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
  await db.insert(categoriesTable).values({
    slug: 'fuel',
    name: 'Carburant',
    kind: 'expense',
    icon: 'fuel',
    color: FAMILY_COLORS.moving,
  })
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
 * Fuel shared with Camille (the contact the rent is shared with), « Au km »
 * (#964), from the month that share starts: she drives the Clio
 * (TotalEnergies fills), the owner the Scénic (Esso fills); their habitual
 * trips, one more week-end at her parents' in the Scénic the last month,
 * a month without car for her three months before, and a trip in her car
 * last month (kept from « Chacun sa voiture »). Rows only: the database folder never calls a domain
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
      mode: 'per_km',
      // #965: the km read but not declared are split half and half.
      odometerCheck: true,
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
      {
        shareId: share.id,
        name: 'Scénic',
        driver: 'me',
        costPerKm: 90,
        // #1125: typed wear, tyres and servicing.
        wearPerKm: 30,
      },
    ])
    .returning({ id: carsTable.id })

  const fills = await db
    .select({
      id: transactionsTable.id,
      rawLabel: transactionsTable.rawLabel,
      bookingDate: transactionsTable.bookingDate,
    })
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
  await seedReadings(db, { fills, scenic, clio, dataUntil })
  const lastMonth = addMonths(`${dataUntil.slice(0, 7)}-01`, -1)
  await db.insert(fuelTripsTable).values({
    shareId: share.id,
    carId: clio.id,
    tripOn: `${lastMonth.slice(0, 7)}-15`,
    km: 120,
  })
  await seedHabits(db, { shareId: share.id, scenic, clio, dataUntil, startsOn })
}

/**
 * « Au km » (#964): their habitual trips, one more week-end at her
 * parents' in the Scénic the data's last month, a month without car for
 * her three months before.
 */
async function seedHabits(
  db: DemoDb,
  {
    shareId,
    scenic,
    clio,
    dataUntil,
    startsOn,
  }: {
    shareId: string
    scenic: { id: string }
    clio: { id: string }
    dataUntil: string
    startsOn: string
  },
): Promise<void> {
  const habits = await db
    .insert(fuelHabitsTable)
    .values([
      {
        shareId: shareId,
        name: 'Boulot',
        driver: 'me',
        carId: scenic.id,
        km: 50,
        timesPerMonth: 20,
      },
      {
        shareId: shareId,
        name: 'Boulot',
        driver: 'contact',
        carId: clio.id,
        km: 16,
        timesPerMonth: 18,
      },
      {
        shareId: shareId,
        name: 'Week-end chez ses parents',
        driver: 'contact',
        carId: clio.id,
        km: 140,
        timesPerMonth: 2,
        // #1125: the round trip's typed toll.
        tollCents: 840,
      },
    ])
    .returning({ id: fuelHabitsTable.id })
  const dataMonth = `${dataUntil.slice(0, 7)}-01`
  await db.insert(fuelTripExtrasTable).values({
    shareId: shareId,
    habitId: habits[2].id,
    month: dataMonth,
    carId: scenic.id,
  })
  const away = addMonths(dataMonth, -3)
  if (away >= startsOn) {
    await db
      .insert(fuelAwayMonthsTable)
      .values({ shareId: shareId, month: away, driver: 'contact' })
  }
}

/**
 * « Compteur » (#965): odometers read at the fills of the last four
 * months, a little above the declared km (trips nobody noted). Synthetic.
 */
async function seedReadings(
  db: DemoDb,
  {
    fills,
    scenic,
    clio,
    dataUntil,
  }: {
    fills: { id: string; rawLabel: string; bookingDate: string }[]
    scenic: { id: string }
    clio: { id: string }
    dataUntil: string
  },
): Promise<void> {
  const since = addMonths(`${dataUntil.slice(0, 7)}-01`, -3)
  const read = fills
    .filter((fill) => fill.bookingDate >= since)
    .sort((a, b) => a.bookingDate.localeCompare(b.bookingDate))
  const odometer = { scenic: 84_210, clio: 51_870 }
  const rows = read.map((fill) => {
    const big = fill.rawLabel.includes('ESSO')
    // Declared: 1 000 km a month in the Scénic, 568 in the Clio.
    if (big) odometer.scenic += 1_140
    else odometer.clio += 610
    return {
      transactionId: fill.id,
      carId: big ? scenic.id : clio.id,
      km: big ? odometer.scenic : odometer.clio,
      // The database sets the fill's date.
      readOn: fill.bookingDate,
    }
  })
  if (rows.length > 0) await db.insert(fuelOdometerReadingsTable).values(rows)
}
