import { eq, inArray } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { isCheckViolation } from './check-violation'
import type * as schema from '#/database/schema'
import { fuelFillCarsTable, fuelOdometerReadingsTable } from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** A transaction and the one that replaces it. */
export interface Replacement {
  fromId: string
  toId: string
}

/**
 * What the owner said of fuel fills, their car (« Voiture ») and odometer
 * (« Compteur »), moves to the rows that replace them (#1915). A row with
 * its own car or odometer keeps it, and never takes another car's km.
 *
 * Rows replaced together move in one call: each reading takes its new row's
 * day, and the database refuses a car's km going down with time, so they
 * all leave the old rows before any is put on a new one. A reading still
 * out of order on its new day is left out rather than failing an import;
 * its car stays.
 */
export async function reattachFuel(
  tx: Db | Tx,
  replacements: readonly Replacement[],
): Promise<void> {
  if (replacements.length === 0) return
  const toOf = new Map(replacements.map((r) => [r.fromId, r.toId]))
  const ids = replacements.flatMap((r) => [r.fromId, r.toId])
  const c = fuelFillCarsTable
  const cars = await tx.select().from(c).where(inArray(c.transactionId, ids))
  const carOf = new Map(cars.map((car) => [car.transactionId, car.carId]))
  for (const car of cars) {
    const toId = toOf.get(car.transactionId)
    if (toId === undefined || carOf.has(toId)) continue
    await tx.update(c).set({ transactionId: toId }).where(eq(c.id, car.id))
    carOf.set(toId, car.carId)
  }

  const r = fuelOdometerReadingsTable
  const readings = await tx
    .select()
    .from(r)
    .where(inArray(r.transactionId, ids))
  const read = new Set(readings.map((reading) => reading.transactionId))
  const moved = readings.flatMap((reading) => {
    const toId = toOf.get(reading.transactionId)
    return toId !== undefined &&
      !read.has(toId) &&
      (carOf.get(toId) ?? reading.carId) === reading.carId
      ? [{ ...reading, transactionId: toId }]
      : []
  })
  if (moved.length === 0) return
  await tx.delete(r).where(
    inArray(
      r.id,
      moved.map((reading) => reading.id),
    ),
  )
  for (const reading of moved.sort((a, b) => a.km - b.km)) {
    // Its own savepoint: a refusal leaves the rest of the import standing.
    await tx
      .transaction(async (inner) => {
        await inner.insert(r).values(reading)
      })
      .catch((error: unknown) => {
        if (!isCheckViolation(error)) throw error
      })
  }
}
