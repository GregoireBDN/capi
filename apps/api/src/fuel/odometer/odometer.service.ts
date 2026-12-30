import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, desc, eq, lt } from 'drizzle-orm'
import { addDays } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  fuelFillCarsTable,
  fuelOdometerReadingsTable,
  fuelShareCategoriesTable,
  transactionsTable,
} from '#/database/schema'
import { type Executor, potFills } from '../month-end'
import { shareReadings } from '../per-km-month'
import type { CarOdometerDto, OdometerDto } from './odometer.dto'
import { latestSpan, spanCostPerKm } from './odometer'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/** A database refusal of a rule (`check_violation`). */
function isCheckViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | undefined
  return e?.code === '23514' || e?.cause?.code === '23514'
}

/** 409 for a reading out of order, the error itself otherwise. */
export function readingError(error: unknown): unknown {
  return isCheckViolation(error)
    ? new ConflictException('Lower than an earlier reading of this car')
    : error
}

/**
 * « Compteur » (#965): the odometer typed at a fill, never asked. Saved
 * at once like « Voiture »; the reading pins the fill's car so a later
 * guess never moves it. Never logs a km.
 */
@Injectable()
export class OdometerService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {}

  /** The fill of a pot and its car (picked, else guessed), or 404. */
  private async fillOf(executor: Executor, transactionId: string) {
    const [row] = await executor
      .select({
        shareId: fuelShareCategoriesTable.shareId,
        bookingDate: transactionsTable.bookingDate,
      })
      .from(transactionsTable)
      .innerJoin(
        fuelShareCategoriesTable,
        eq(fuelShareCategoriesTable.categoryId, transactionsTable.categoryId),
      )
      .where(eq(transactionsTable.id, transactionId))
    if (!row) throw new NotFoundException('Not a fill of a fuel pot')
    const fills = await potFills(executor, row.shareId, {
      from: row.bookingDate,
      to: addDays(row.bookingDate, 1),
    })
    const fill = fills.find((f) => f.id === transactionId)
    if (!fill) throw new NotFoundException('Not a fill of a fuel pot')
    return { ...fill, shareId: row.shareId }
  }

  async get(transactionId: string): Promise<OdometerDto> {
    const db = this.database.db
    const fill = await this.fillOf(db, transactionId)
    const [reading] = await db
      .select({ km: fuelOdometerReadingsTable.km })
      .from(fuelOdometerReadingsTable)
      .where(eq(fuelOdometerReadingsTable.transactionId, transactionId))
    return {
      km: reading?.km ?? null,
      carId: fill.carId,
      previousKm: await this.previousKm(db, fill.carId, fill.bookingDate),
    }
  }

  /** The car's last reading before `day`. */
  private async previousKm(
    executor: Executor,
    carId: string | null,
    day: string,
  ): Promise<number | null> {
    if (carId === null) return null
    const r = fuelOdometerReadingsTable
    const [row] = await executor
      .select({ km: r.km })
      .from(r)
      .where(and(eq(r.carId, carId), lt(r.readOn, day)))
      .orderBy(desc(r.readOn), desc(r.km))
      .limit(1)
    return row?.km ?? null
  }

  /** Saves or takes away a fill's reading; 409 when out of order. */
  async set(transactionId: string, km: number | null): Promise<OdometerDto> {
    try {
      await this.database.db.transaction(async (tx) => {
        if (km === null) {
          await tx
            .delete(fuelOdometerReadingsTable)
            .where(eq(fuelOdometerReadingsTable.transactionId, transactionId))
          return
        }
        const fill = await this.fillOf(tx, transactionId)
        if (fill.carId === null) {
          throw new NotFoundException('This pot has no car yet')
        }
        await this.pinCar(tx, transactionId, fill.carId)
        await tx
          .insert(fuelOdometerReadingsTable)
          // The database sets the date from the fill.
          .values({
            transactionId,
            carId: fill.carId,
            km,
            readOn: '1970-01-01',
          })
          .onConflictDoUpdate({
            target: [
              fuelOdometerReadingsTable.userId,
              fuelOdometerReadingsTable.transactionId,
            ],
            set: { carId: fill.carId, km },
          })
      })
    } catch (error) {
      throw readingError(error)
    }
    return this.get(transactionId)
  }

  private async pinCar(tx: Tx, transactionId: string, carId: string) {
    await tx
      .insert(fuelFillCarsTable)
      .values({ transactionId, carId })
      .onConflictDoNothing()
  }
}

/** What a car's odometer said last. */
export interface LastReading {
  readonly carId: string
  readonly km: number
  readonly readOn: string
}

/** The last reading of each car that has one. */
export async function lastReadings(executor: Executor): Promise<LastReading[]> {
  const r = fuelOdometerReadingsTable
  return executor
    .selectDistinctOn([r.carId], {
      carId: r.carId,
      km: r.km,
      readOn: r.readOn,
    })
    .from(r)
    .orderBy(r.carId, desc(r.readOn), desc(r.km))
}

/** Each car's last two readings, real km and real cost (#965). */
export async function carOdometers(
  executor: Executor,
  shareId: string,
  cars: readonly { id: string }[],
): Promise<Map<string, CarOdometerDto>> {
  const out = new Map<string, CarOdometerDto>()
  const carIds = cars.map((car) => car.id)
  if (carIds.length === 0) return out
  const readings = await shareReadings(executor, shareId, {
    from: '0001-01-01',
    to: '9999-12-31',
  })
  const spans = carIds
    .map((carId) => latestSpan(readings.filter((r) => r.carId === carId)))
    .filter((span) => span !== null)
  if (spans.length === 0) return out
  const from = spans.map((s) => s.from.readOn).sort()[0]
  const to =
    spans
      .map((s) => s.to.readOn)
      .sort()
      .at(-1) ?? from
  const fills = await potFills(executor, shareId, {
    from: addDays(from, 1),
    to: addDays(to, 1),
  })
  for (const span of spans) {
    out.set(span.to.carId, {
      fromOn: span.from.readOn,
      toOn: span.to.readOn,
      km: span.km,
      costPerKm: spanCostPerKm(span, fills),
    })
  }
  return out
}
