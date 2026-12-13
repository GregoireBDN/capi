import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { addMonths, parisToday } from '#/common/calendar'
import { dataUntil } from '#/coverage'
import { DatabaseService } from '#/database/database.service'
import { expectedNameCopies } from '#/database/name-copies'
import {
  carsTable,
  categoriesTable,
  contactsTable,
  fuelFillCarsTable,
  fuelOdometerReadingsTable,
  fuelMonthsTable,
  fuelShareCategoriesTable,
  fuelSharesTable,
  fuelTripsTable,
  transactionsTable,
} from '#/database/schema'
import type { FuelShareMode } from '#/database/schema'
import { autoOffsetContacts, LinkedService, writeOwed } from '#/owed'
import type {
  CarDto,
  CarInputDto,
  CreateFuelShareDto,
  FuelMonthDto,
  FuelPotDto,
  FuelShareDto,
  FuelSharesDto,
  TripInputDto,
  UpdateCarDto,
  UpdateFuelShareDto,
} from './dto/fuel.dto'
import {
  borrowedTrips,
  computeMonth,
  type Executor,
  writeDueFuelMonths,
} from './month-end'
import { carOdometers, readingError } from './odometer/odometer.service'
import { shareHabits } from './per-km-month'
import {
  costsNow,
  perKmContactCents,
  perKmView,
  withCostNow,
} from './per-km-views'
import { tripCents } from './split'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/** How many months a person's page shows. */
const MONTHS_SHOWN = 13

/**
 * Fuel shared with a contact (#963): Réglages › Voitures, the « Voiture »
 * of a fill, the trips in the other's car, and the months shown on the
 * person's page. Never logs a name, a km or an amount.
 */
@Injectable()
export class FuelService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LinkedService) private readonly linked: LinkedService,
  ) {}

  /** Writes in one transaction, then brings linked contacts up to date. */
  private write<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return writeOwed(this.database, this.linked, fn)
  }

  /**
   * The month ends due, written as of now (the session's writes call it so
   * a past start or a change shows at once), offset where the owner asked.
   */
  async writeMonthEnds(tx: Tx, now: Date, shareId?: string): Promise<number> {
    const run = await writeDueFuelMonths(tx, {
      today: parisToday(now),
      dataUntil: await dataUntil(tx, { now }),
      shareId,
    })
    await autoOffsetContacts(tx, run.contacts, now)
    return run.written
  }

  /** The job's run for the current owner: its month ends due, synced. */
  writeDueMonths(now: Date = new Date()): Promise<number> {
    return this.write((tx) => this.writeMonthEnds(tx, now))
  }

  async list(now: Date = new Date()): Promise<FuelSharesDto> {
    const db = this.database.db
    const s = fuelSharesTable
    const shares = await db
      .select({
        id: s.id,
        contactId: s.contactId,
        contactName: contactsTable.name,
        mode: s.mode,
        contactBps: s.contactBps,
        startsOn: s.startsOn,
        odometerCheck: s.odometerCheck,
      })
      .from(s)
      .innerJoin(contactsTable, eq(contactsTable.id, s.contactId))
      .orderBy(asc(s.createdAt), asc(s.id))
    if (shares.length === 0) return { shares: [] }
    const ids = shares.map((share) => share.id)
    const [categories, cars] = await Promise.all([
      db
        .select({
          shareId: fuelShareCategoriesTable.shareId,
          categoryId: fuelShareCategoriesTable.categoryId,
        })
        .from(fuelShareCategoriesTable)
        .where(inArray(fuelShareCategoriesTable.shareId, ids))
        .orderBy(asc(fuelShareCategoriesTable.createdAt)),
      db
        .select()
        .from(carsTable)
        .where(inArray(carsTable.shareId, ids))
        .orderBy(asc(carsTable.createdAt), asc(carsTable.id)),
    ])
    return {
      shares: await Promise.all(
        shares.map(async (share) => {
          const costs = await costsNow(db, share.id, now)
          const own = cars.filter((car) => car.shareId === share.id)
          const odometers = await carOdometers(db, share.id, own)
          return {
            ...share,
            categoryIds: categories
              .filter((row) => row.shareId === share.id)
              .map((row) => row.categoryId),
            cars: own.map((car) =>
              withCostNow(toCarDto(car), costs, odometers),
            ),
            habits: await shareHabits(db, share.id),
            lastPot: await this.lastPot(db, share, now),
          }
        }),
      ),
    }
  }

  /**
   * The latest month with fills: last month's, else this one's so far,
   * with what each mode needs to split it.
   */
  private async lastPot(
    executor: Executor,
    share: { id: string; odometerCheck: boolean },
    now: Date,
  ): Promise<FuelPotDto | null> {
    const shareId = share.id
    const current = parisToday(now).slice(0, 7)
    const previous = addMonths(`${current}-01`, -1).slice(0, 7)
    for (const month of [previous, current]) {
      const computed = await computeMonth(
        executor,
        { id: shareId, mode: 'own_car', contactBps: null },
        month,
      )
      if (computed.potCents === 0) continue
      const trips = (who: 'me' | 'contact') =>
        computed.trips
          .filter((trip) => trip.borrower === who)
          .reduce((sum, trip) => sum + tripCents(trip), 0)
      return {
        month,
        potCents: computed.potCents,
        contactCarCents: computed.fills
          .filter((fill) => fill.driver === 'contact')
          .reduce((sum, fill) => sum + fill.amountCents, 0),
        contactTripsCents: trips('contact'),
        ownerTripsCents: trips('me'),
        perKmContactCents: await perKmContactCents(executor, share, month),
      }
    }
    return null
  }

  private async share(id: string): Promise<FuelShareDto> {
    const { shares } = await this.list()
    const share = shares.find((row) => row.id === id)
    if (!share) throw new NotFoundException('Fuel share not found')
    return share
  }

  /** Checks the categories are the user's expense categories. */
  private async checkCategories(tx: Tx, ids: string[]): Promise<void> {
    const rows = await tx
      .select({ id: categoriesTable.id, kind: categoriesTable.kind })
      .from(categoriesTable)
      .where(inArray(categoriesTable.id, ids))
    if (rows.length !== ids.length || rows.some((r) => r.kind !== 'expense')) {
      throw new BadRequestException('categoryIds must be expense categories')
    }
  }

  private async replaceCategories(
    tx: Tx,
    shareId: string,
    ids: string[],
  ): Promise<void> {
    await this.checkCategories(tx, ids)
    const taken = await tx
      .select({ id: fuelShareCategoriesTable.id })
      .from(fuelShareCategoriesTable)
      .where(inArray(fuelShareCategoriesTable.categoryId, ids))
    const mine = await tx
      .select({ id: fuelShareCategoriesTable.id })
      .from(fuelShareCategoriesTable)
      .where(eq(fuelShareCategoriesTable.shareId, shareId))
    const mineIds = new Set(mine.map((row) => row.id))
    if (taken.some((row) => !mineIds.has(row.id))) {
      throw new ConflictException('A category already fills another pot')
    }
    await tx
      .delete(fuelShareCategoriesTable)
      .where(eq(fuelShareCategoriesTable.shareId, shareId))
    await tx
      .insert(fuelShareCategoriesTable)
      .values(ids.map((categoryId) => ({ shareId, categoryId })))
  }

  async create(
    dto: CreateFuelShareDto,
    now: Date = new Date(),
  ): Promise<FuelShareDto> {
    const current = parisToday(now).slice(0, 7)
    const startsIn = dto.startsIn ?? current
    if (startsIn > current) {
      throw new BadRequestException('startsIn cannot be a future month')
    }
    const mode = dto.mode ?? 'half'
    const id = await this.write(async (tx) => {
      const [contact] = await tx
        .select({ id: contactsTable.id })
        .from(contactsTable)
        .where(eq(contactsTable.id, dto.contactId))
      if (!contact) throw new BadRequestException('Unknown contact')
      const [existing] = await tx
        .select({ id: fuelSharesTable.id })
        .from(fuelSharesTable)
        .where(eq(fuelSharesTable.contactId, dto.contactId))
      if (existing) {
        throw new ConflictException('Fuel is already shared with this contact')
      }
      const copies = expectedNameCopies('Essence')
      const [row] = await tx
        .insert(fuelSharesTable)
        .values({
          contactId: dto.contactId,
          mode,
          contactBps: bpsFor(mode, dto.contactBps),
          startsOn: `${startsIn}-01`,
          debtRawLabel: copies.expectedRawLabel,
          debtMerchant: copies.expectedMerchant,
        })
        .returning({ id: fuelSharesTable.id })
      await this.replaceCategories(tx, row.id, dto.categoryIds)
      await this.writeMonthEnds(tx, now, row.id)
      return row.id
    })
    return this.share(id)
  }

  /**
   * Changes the mode, the percentage or the categories: the months not
   * written yet follow, a written month never moves.
   */
  async update(
    id: string,
    dto: UpdateFuelShareDto,
    now: Date = new Date(),
  ): Promise<FuelShareDto> {
    await this.write(async (tx) => {
      const [row] = await tx
        .select()
        .from(fuelSharesTable)
        .where(eq(fuelSharesTable.id, id))
        .for('update')
      if (!row) throw new NotFoundException('Fuel share not found')
      const mode = dto.mode ?? row.mode
      const bps =
        dto.contactBps === undefined
          ? mode === row.mode
            ? row.contactBps
            : null
          : dto.contactBps
      const copies = row.debtRawLabel ? null : expectedNameCopies('Essence')
      await tx
        .update(fuelSharesTable)
        .set({
          mode,
          contactBps: bpsFor(mode, bps),
          odometerCheck: dto.odometerCheck ?? row.odometerCheck,
          ...(copies
            ? {
                debtRawLabel: copies.expectedRawLabel,
                debtMerchant: copies.expectedMerchant,
              }
            : {}),
        })
        .where(eq(fuelSharesTable.id, id))
      if (dto.categoryIds) await this.replaceCategories(tx, id, dto.categoryIds)
      await this.writeMonthEnds(tx, now, id)
    })
    return this.share(id)
  }

  /**
   * Stops sharing fuel with them: the share, its cars and trips go; what
   * past month ends wrote stays in « Dépenses partagées ».
   */
  async remove(id: string): Promise<void> {
    await this.write(async (tx) => {
      const rows = await tx
        .delete(fuelSharesTable)
        .where(eq(fuelSharesTable.id, id))
        .returning({ id: fuelSharesTable.id })
      if (rows.length === 0) throw new NotFoundException('Fuel share not found')
    })
  }

  async addCar(shareId: string, dto: CarInputDto): Promise<CarDto> {
    const car = await this.write(async (tx) => {
      const [share] = await tx
        .select({ id: fuelSharesTable.id })
        .from(fuelSharesTable)
        .where(eq(fuelSharesTable.id, shareId))
      if (!share) throw new NotFoundException('Fuel share not found')
      const [car] = await tx
        .insert(carsTable)
        .values({
          shareId,
          name: dto.name,
          driver: dto.driver,
          costPerKm: dto.costPerKm ?? null,
          wearPerKm: dto.wearPerKm ?? null,
        })
        .returning()
      return car
    })
    return this.carNow(car)
  }

  /** A car with the cost « Au km » uses now. */
  private async carNow(car: typeof carsTable.$inferSelect): Promise<CarDto> {
    const db = this.database.db
    const costs = await costsNow(db, car.shareId, new Date())
    const odometers = await carOdometers(db, car.shareId, [car])
    return withCostNow(toCarDto(car), costs, odometers)
  }

  async updateCar(id: string, dto: UpdateCarDto): Promise<CarDto> {
    const car = await this.write(async (tx) => {
      const [car] = await tx
        .update(carsTable)
        .set({
          ...(dto.name === undefined ? {} : { name: dto.name }),
          ...(dto.driver === undefined ? {} : { driver: dto.driver }),
          ...(dto.costPerKm === undefined ? {} : { costPerKm: dto.costPerKm }),
          ...(dto.wearPerKm === undefined ? {} : { wearPerKm: dto.wearPerKm }),
        })
        .where(eq(carsTable.id, id))
        .returning()
      if (!car) throw new NotFoundException('Car not found')
      return car
    })
    return this.carNow(car)
  }

  /** Removes a car: its picked fills are guessed again, its trips go. */
  async removeCar(id: string): Promise<void> {
    await this.write(async (tx) => {
      const rows = await tx
        .delete(carsTable)
        .where(eq(carsTable.id, id))
        .returning({ id: carsTable.id })
      if (rows.length === 0) throw new NotFoundException('Car not found')
    })
  }

  /** « J’ai pris l’autre voiture »: a trip in the car the other drives. */
  async addTrip(
    shareId: string,
    dto: TripInputDto,
    now: Date = new Date(),
  ): Promise<FuelMonthDto[]> {
    if (dto.tripOn > parisToday(now)) {
      throw new BadRequestException('tripOn cannot be in the future')
    }
    await this.write(async (tx) => {
      const [car] = await tx
        .select({ id: carsTable.id })
        .from(carsTable)
        .where(and(eq(carsTable.id, dto.carId), eq(carsTable.shareId, shareId)))
      if (!car)
        throw new BadRequestException('carId is not a car of this share')
      const [written] = await tx
        .select({ id: fuelMonthsTable.id })
        .from(fuelMonthsTable)
        .where(
          and(
            eq(fuelMonthsTable.shareId, shareId),
            eq(fuelMonthsTable.month, `${dto.tripOn.slice(0, 7)}-01`),
          ),
        )
      if (written) {
        throw new ConflictException('That month is already shared out')
      }
      await tx.insert(fuelTripsTable).values({
        shareId,
        carId: dto.carId,
        tripOn: dto.tripOn,
        km: dto.km,
      })
    })
    return this.months(shareId, now)
  }

  async removeTrip(id: string): Promise<void> {
    await this.write(async (tx) => {
      const [trip] = await tx
        .select({
          shareId: fuelTripsTable.shareId,
          tripOn: fuelTripsTable.tripOn,
        })
        .from(fuelTripsTable)
        .where(eq(fuelTripsTable.id, id))
      if (!trip) throw new NotFoundException('Trip not found')
      const [written] = await tx
        .select({ id: fuelMonthsTable.id })
        .from(fuelMonthsTable)
        .where(
          and(
            eq(fuelMonthsTable.shareId, trip.shareId),
            eq(fuelMonthsTable.month, `${trip.tripOn.slice(0, 7)}-01`),
          ),
        )
      if (written) {
        throw new ConflictException('That month is already shared out')
      }
      await tx.delete(fuelTripsTable).where(eq(fuelTripsTable.id, id))
    })
  }

  /**
   * « Voiture » in the editor: the car a fill went in (null: guessed
   * again). Only a car of the pot the fill's category fills.
   */
  async setFillCar(transactionId: string, carId: string | null): Promise<void> {
    await this.write(async (tx) => {
      if (carId === null) {
        await tx
          .delete(fuelFillCarsTable)
          .where(eq(fuelFillCarsTable.transactionId, transactionId))
        return
      }
      const [row] = await tx
        .select({ id: transactionsTable.id })
        .from(transactionsTable)
        .innerJoin(
          fuelShareCategoriesTable,
          eq(fuelShareCategoriesTable.categoryId, transactionsTable.categoryId),
        )
        .innerJoin(
          carsTable,
          eq(carsTable.shareId, fuelShareCategoriesTable.shareId),
        )
        .where(
          and(eq(transactionsTable.id, transactionId), eq(carsTable.id, carId)),
        )
      if (!row) {
        throw new BadRequestException('carId is not a car of this fill’s pot')
      }
      await tx
        .insert(fuelFillCarsTable)
        .values({ transactionId, carId })
        .onConflictDoUpdate({
          target: [fuelFillCarsTable.userId, fuelFillCarsTable.transactionId],
          set: { carId },
        })
      // Its « Compteur » (#965) follows: 409 when out of order there.
      await tx
        .update(fuelOdometerReadingsTable)
        .set({ carId })
        .where(eq(fuelOdometerReadingsTable.transactionId, transactionId))
        .catch((error: unknown) => Promise.reject(readingError(error)))
    })
  }

  /**
   * The months of a share for the person's page, newest first: the month
   * ends written (as they were written) and the months not written yet,
   * computed now (pale there).
   */
  async months(
    shareId: string,
    now: Date = new Date(),
  ): Promise<FuelMonthDto[]> {
    const db = this.database.db
    const [share] = await db
      .select()
      .from(fuelSharesTable)
      .where(eq(fuelSharesTable.id, shareId))
    if (!share) throw new NotFoundException('Fuel share not found')
    const current = parisToday(now).slice(0, 7)
    const written = await db
      .select()
      .from(fuelMonthsTable)
      .where(eq(fuelMonthsTable.shareId, shareId))
      .orderBy(desc(fuelMonthsTable.month))
      .limit(MONTHS_SHOWN)
    const byMonth = new Map(written.map((row) => [row.month.slice(0, 7), row]))
    const months: FuelMonthDto[] = []
    for (
      let first = `${current}-01`, looked = 0;
      first >= share.startsOn && looked < MONTHS_SHOWN * 2;
      first = addMonths(first, -1), looked += 1
    ) {
      const month = first.slice(0, 7)
      const done = byMonth.get(month)
      const mode: FuelShareMode = done?.mode ?? share.mode
      // A written month reads as it was written (#965).
      const odometerCheck = done?.odometerCheck ?? share.odometerCheck
      const computed = await computeMonth(
        db,
        { ...share, mode, odometerCheck },
        month,
      )
      // « Au km » (#964) has no trip in the other's car: its extras say it.
      const trips =
        mode === 'own_car' || mode === 'per_km'
          ? computed.trips
          : await borrowedTrips(db, shareId, {
              from: first,
              to: addMonths(first, 1),
            })
      // « Au km »: the current month shows from its first day, so its
      // exceptions can be noted before its first fill.
      const open = month === current && mode === 'per_km'
      if (!done && !open && computed.potCents === 0 && trips.length === 0) {
        continue
      }
      if (months.length === MONTHS_SHOWN) break
      months.push({
        month,
        written: done !== undefined,
        mode,
        potCents: done?.potCents ?? computed.potCents,
        contactCents: done?.contactCents ?? computed.contactCents,
        fills: computed.fills.map((fill) => ({
          transactionId: fill.id,
          bookingDate: fill.bookingDate,
          amountCents: fill.amountCents,
          carId: fill.carId,
          picked: fill.picked,
        })),
        trips: trips.map((trip) => ({
          id: trip.id,
          carId: trip.carId,
          tripOn: trip.tripOn,
          km: trip.km,
          cents: tripCents(trip),
          borrower: trip.borrower,
        })),
        perKm: perKmView(computed.perKm),
      })
    }
    return months
  }
}

/** The percentage a mode keeps: `percent` only, half by default. */
function bpsFor(mode: FuelShareMode, bps: number | null | undefined) {
  return mode === 'percent' ? (bps ?? 5_000) : null
}

function toCarDto(
  row: typeof carsTable.$inferSelect,
): Omit<CarDto, 'costNow' | 'costMeasured' | 'costRead' | 'odometer'> {
  return {
    id: row.id,
    name: row.name,
    driver: row.driver,
    costPerKm: row.costPerKm,
    wearPerKm: row.wearPerKm,
  }
}
