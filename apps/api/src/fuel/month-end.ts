import {
  and,
  asc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  lte,
  ne,
  notExists,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import { addMonths, monthEnd } from '#/common/calendar'
import { currentTextKeys } from '#/common/encryption/user-text'
import type * as schema from '#/database/schema'
import {
  carsTable,
  fuelFillCarsTable,
  fuelMonthsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  fuelTripsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import type { FuelDriver, FuelShareMode } from '#/database/schema'
import { type PerKmMonth, perKmMonth, windowMonths } from './per-km-month'
import {
  type BorrowedTrip,
  contactPart,
  guessCar,
  type PotFill,
  potCents,
  spreadOverFills,
} from './split'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
export type Executor = Db | Tx

/**
 * A fuel share's months (#963): the pot of a month read from the owner's
 * expenses, and the month end written as receivables. Never logs a label
 * or an amount.
 */

/** What a month end reads of a share. */
export interface ShareForMonths {
  id: string
  contactId: string
  mode: FuelShareMode
  contactBps: number | null
  /** « Vérifier au compteur » (#965). */
  odometerCheck?: boolean
  startsOn: string
  debtRawLabel: string | null
  debtMerchant: string | null
}

/** A fill of a month, its car picked by hand or guessed. */
export interface MonthFill extends PotFill {
  bookingDate: string
  carId: string | null
  /** True when the owner picked the car (« Voiture »), false when guessed. */
  picked: boolean
}

/** A car with what the guess and the trips need. */
interface CarInfo {
  id: string
  driver: FuelDriver
  costPerKm: number | null
}

/** The share's cars and the amounts of the fills picked for each. */
async function carsOf(executor: Executor, shareId: string) {
  const cars: CarInfo[] = await executor
    .select({
      id: carsTable.id,
      driver: carsTable.driver,
      costPerKm: carsTable.costPerKm,
    })
    .from(carsTable)
    .where(eq(carsTable.shareId, shareId))
    .orderBy(asc(carsTable.createdAt), asc(carsTable.id))
  const picked =
    cars.length === 0
      ? []
      : await executor
          .select({
            carId: fuelFillCarsTable.carId,
            amountCents: transactionsTable.amountCents,
          })
          .from(fuelFillCarsTable)
          .innerJoin(
            transactionsTable,
            eq(transactionsTable.id, fuelFillCarsTable.transactionId),
          )
          .where(
            inArray(
              fuelFillCarsTable.carId,
              cars.map((car) => car.id),
            ),
          )
  return {
    cars,
    guess: cars.map((car) => ({
      id: car.id,
      driver: car.driver,
      picked: picked
        .filter((row) => row.carId === car.id)
        .map((row) => -row.amountCents),
    })),
  }
}

/**
 * The fills of the share's pot booked in `[from, to)`: the owner's money
 * out on one of his accounts in one of the share's categories, not split,
 * shared with nobody (a fill shared by hand keeps its own share), each
 * with its car (picked, else guessed).
 */
export async function potFills(
  executor: Executor,
  shareId: string,
  { from, to }: { from: string; to: string },
): Promise<MonthFill[]> {
  const t = transactionsTable
  const categories = executor
    .select({ id: fuelShareCategoriesTable.categoryId })
    .from(fuelShareCategoriesTable)
    .where(eq(fuelShareCategoriesTable.shareId, shareId))
  const rows = await executor
    .select({
      id: t.id,
      amountCents: t.amountCents,
      bookingDate: t.bookingDate,
      carId: fuelFillCarsTable.carId,
    })
    .from(t)
    .leftJoin(fuelFillCarsTable, eq(fuelFillCarsTable.transactionId, t.id))
    .where(
      and(
        isNotNull(t.accountId),
        lt(t.amountCents, 0),
        eq(t.kind, 'expense'),
        inArray(t.categoryId, categories),
        gte(t.bookingDate, from),
        lt(t.bookingDate, to),
        notExists(
          executor
            .select({ one: sql`1` })
            .from(transactionSplitsTable)
            .where(eq(transactionSplitsTable.transactionId, t.id)),
        ),
        notExists(
          executor
            .select({ one: sql`1` })
            .from(receivablesTable)
            .where(
              and(
                eq(receivablesTable.transactionId, t.id),
                ne(receivablesTable.origin, 'fuel'),
              ),
            ),
        ),
      ),
    )
    .orderBy(asc(t.bookingDate), asc(t.id))
  const { cars, guess } = await carsOf(executor, shareId)
  const driverOf = new Map(cars.map((car) => [car.id, car.driver]))
  return rows.map((row) => {
    const amountCents = -row.amountCents
    const carId = row.carId ?? guessCar(amountCents, guess)
    return {
      id: row.id,
      amountCents,
      bookingDate: row.bookingDate,
      carId,
      picked: row.carId !== null,
      driver: carId === null ? null : (driverOf.get(carId) ?? null),
    }
  })
}

/** The trips in the other's car of `[from, to)`, as the split reads them. */
export async function borrowedTrips(
  executor: Executor,
  shareId: string,
  { from, to }: { from: string; to: string },
): Promise<(BorrowedTrip & { id: string; carId: string; tripOn: string })[]> {
  const rows = await executor
    .select({
      id: fuelTripsTable.id,
      carId: fuelTripsTable.carId,
      tripOn: fuelTripsTable.tripOn,
      km: fuelTripsTable.km,
      costPerKm: carsTable.costPerKm,
      driver: carsTable.driver,
    })
    .from(fuelTripsTable)
    .innerJoin(carsTable, eq(carsTable.id, fuelTripsTable.carId))
    .where(
      and(
        eq(fuelTripsTable.shareId, shareId),
        gte(fuelTripsTable.tripOn, from),
        lt(fuelTripsTable.tripOn, to),
      ),
    )
    .orderBy(asc(fuelTripsTable.tripOn), asc(fuelTripsTable.id))
  return rows.map((row) => ({
    id: row.id,
    carId: row.carId,
    tripOn: row.tripOn,
    km: row.km,
    costPerKm: row.costPerKm,
    borrower: row.driver === 'me' ? 'contact' : 'me',
  }))
}

/** A month as computed now: its fills, trips, pot and the contact's part. */
export async function computeMonth(
  executor: Executor,
  share: Pick<ShareForMonths, 'id' | 'mode' | 'contactBps' | 'odometerCheck'>,
  month: string,
) {
  const first = `${month}-01`
  const range = { from: first, to: addMonths(first, 1) }
  const perKm = share.mode === 'per_km'
  // « Au km » measures each car's cost on the months before too (#964).
  const read = perKm ? { ...range, from: windowMonths(month)[0] } : range
  const [readFills, trips] = await Promise.all([
    potFills(executor, share.id, read),
    share.mode === 'own_car'
      ? borrowedTrips(executor, share.id, range)
      : Promise.resolve([]),
  ])
  const fills = readFills.filter((fill) => fill.bookingDate >= first)
  const km: PerKmMonth | null = perKm
    ? await perKmMonth(executor, {
        shareId: share.id,
        month,
        windowFills: readFills,
        odometerCheck: share.odometerCheck ?? false,
      })
    : null
  return {
    fills,
    trips,
    perKm: km,
    potCents: potCents(fills),
    contactCents: contactPart({ ...share, weight: km?.weight }, fills, trips),
  }
}

/**
 * The months of a share whose end can be written as of `today`, oldest
 * first: from its start up to the last month before today's (Europe/Paris)
 * the data covers whole (`dataUntil` on or after its last day: a partial
 * or empty month waits), not written yet.
 */
export function dueMonths(
  startsOn: string,
  {
    today,
    dataUntil,
    written,
  }: {
    today: string
    dataUntil: string | null
    written: ReadonlySet<string>
  },
): string[] {
  const due: string[] = []
  if (dataUntil === null) return due
  for (
    let first = startsOn;
    first < `${today.slice(0, 7)}-01`;
    first = addMonths(first, 1)
  ) {
    const month = first.slice(0, 7)
    if (monthEnd(month) > dataUntil) break
    if (!written.has(first)) due.push(month)
  }
  return due
}

/** The debt's label: the copies made under the key, else the clear word. */
function debtText(share: ShareForMonths, job: boolean) {
  if (share.debtRawLabel && share.debtMerchant) {
    return {
      rawLabel: sql`${share.debtRawLabel}::text`,
      merchant: sql`${share.debtMerchant}::text`,
    }
  }
  return job ? null : { rawLabel: 'Essence', merchant: 'Essence' }
}

/**
 * Writes one month end: the `fuel_months` row, then what the contact owes
 * as `owed_to_me` shares spread over the month's fills (origin `fuel`), or
 * what the owner owes as one « Essence » debt on the month's last day (a
 * manual expense without an account paid by the contact, in the share's
 * first category, and its `i_owe` receivable), as « Quelqu’un a payé pour
 * moi » writes it. False when the debt's label cannot be written by a job
 * (the month waits for the owner's next visit).
 */
async function writeMonth(
  tx: Tx,
  { share, month, job }: { share: ShareForMonths; month: string; job: boolean },
): Promise<boolean> {
  const computed = await computeMonth(tx, share, month)
  const owed = computed.contactCents
  const text = owed < 0 ? debtText(share, job) : null
  if (owed < 0 && text === null) return false
  const [row] = await tx
    .insert(fuelMonthsTable)
    .values({
      shareId: share.id,
      month: `${month}-01`,
      mode: share.mode,
      odometerCheck: share.mode === 'per_km' && (share.odometerCheck ?? false),
      potCents: computed.potCents,
      contactCents: owed,
    })
    .onConflictDoNothing()
    .returning({ id: fuelMonthsTable.id })
  if (!row) return false
  if (owed > 0) {
    const parts = spreadOverFills(owed, computed.fills)
    if (parts.length > 0) {
      await tx.insert(receivablesTable).values(
        parts.map((part) => ({
          direction: 'owed_to_me' as const,
          transactionId: part.id,
          contactId: share.contactId,
          amountCents: part.cents,
          origin: 'fuel' as const,
        })),
      )
    }
  } else if (owed < 0 && text) {
    const [category] = await tx
      .select({ id: fuelShareCategoriesTable.categoryId })
      .from(fuelShareCategoriesTable)
      .where(eq(fuelShareCategoriesTable.shareId, share.id))
      .orderBy(asc(fuelShareCategoriesTable.createdAt))
      .limit(1)
    const [debt] = await tx
      .insert(transactionsTable)
      .values({
        accountId: null,
        paidByContactId: share.contactId,
        bookingDate: monthEnd(month),
        amountCents: owed,
        ...text,
        kind: 'expense',
        categoryId: category?.id ?? null,
        needsReview: category === undefined,
        manual: true,
        dedupeHash: `manual:${randomUUID()}`,
      })
      .returning({ id: transactionsTable.id })
    await tx.insert(receivablesTable).values({
      direction: 'i_owe',
      transactionId: debt.id,
      contactId: share.contactId,
      amountCents: -owed,
      billCents: -owed,
      origin: 'fuel',
    })
  }
  return true
}

/**
 * Writes the month ends due as of `today` of the user's fuel shares (one,
 * or all), in `tx`. Returns how many months were written; the contacts
 * they concern in `contacts`. Concurrent runs wait for each other, and a
 * month is written once (`fuel_months_month_unique`).
 */
export async function writeDueFuelMonths(
  tx: Tx,
  {
    today,
    dataUntil,
    shareId,
  }: { today: string; dataUntil: string | null; shareId?: string },
): Promise<{ written: number; contacts: string[] }> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('fuel_months'))`)
  const keys = currentTextKeys()
  const job = !!keys?.job && keys.encrypted
  const s = fuelSharesTable
  const shares: ShareForMonths[] = await tx
    .select({
      id: s.id,
      contactId: s.contactId,
      mode: s.mode,
      contactBps: s.contactBps,
      odometerCheck: s.odometerCheck,
      startsOn: s.startsOn,
      debtRawLabel: s.debtRawLabel,
      debtMerchant: s.debtMerchant,
    })
    .from(s)
    .where(shareId === undefined ? undefined : eq(s.id, shareId))
  let written = 0
  const contacts = new Set<string>()
  for (const share of shares) {
    const done = await tx
      .select({ month: fuelMonthsTable.month })
      .from(fuelMonthsTable)
      .where(
        and(
          eq(fuelMonthsTable.shareId, share.id),
          lte(fuelMonthsTable.month, today),
        ),
      )
    const due = dueMonths(share.startsOn, {
      today,
      dataUntil,
      written: new Set(done.map((row) => row.month)),
    })
    for (const month of due) {
      if (!(await writeMonth(tx, { share, month, job }))) break
      written += 1
      contacts.add(share.contactId)
    }
  }
  return { written, contacts: [...contacts] }
}
