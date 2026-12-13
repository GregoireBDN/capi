import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  carsTable,
  fuelAwayMonthsTable,
  fuelHabitsTable,
  fuelMonthsTable,
  fuelSharesTable,
  fuelTripExtrasTable,
} from '#/database/schema'
import type { FuelMonthDto } from './dto/fuel.dto'
import type {
  AwayInputDto,
  ExtraTripInputDto,
  HabitDto,
  HabitInputDto,
  UpdateHabitDto,
} from './dto/per-km.dto'
import { FuelService } from './fuel.service'

type Tx = Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0]

/**
 * « Au km » (#964): habitual trips declared once in Réglages › Voitures,
 * and the month's exceptions noted from the person's page (« + trajet »,
 * « Pas de voiture ce mois »). A month shared out keeps its exceptions
 * (409, and a database rule). Never logs a name or a km.
 */
@Injectable()
export class PerKmService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FuelService) private readonly fuel: FuelService,
  ) {}

  private async checkShare(tx: Tx, shareId: string): Promise<void> {
    const [share] = await tx
      .select({ id: fuelSharesTable.id })
      .from(fuelSharesTable)
      .where(eq(fuelSharesTable.id, shareId))
    if (!share) throw new NotFoundException('Fuel share not found')
  }

  private async checkCar(tx: Tx, shareId: string, carId: string) {
    const [car] = await tx
      .select({ id: carsTable.id })
      .from(carsTable)
      .where(and(eq(carsTable.id, carId), eq(carsTable.shareId, shareId)))
    if (!car) throw new BadRequestException('carId is not a car of this share')
  }

  /** 409 when `month` (first day) of the share is shared out. */
  private async checkOpen(tx: Tx, shareId: string, month: string) {
    const [written] = await tx
      .select({ id: fuelMonthsTable.id })
      .from(fuelMonthsTable)
      .where(
        and(
          eq(fuelMonthsTable.shareId, shareId),
          eq(fuelMonthsTable.month, month),
        ),
      )
    if (written) throw new ConflictException('That month is already shared out')
  }

  private checkMonth(month: string, now: Date) {
    if (month > parisToday(now).slice(0, 7)) {
      throw new BadRequestException('month cannot be in the future')
    }
  }

  async addHabit(shareId: string, dto: HabitInputDto): Promise<HabitDto> {
    return this.database.db.transaction(async (tx) => {
      await this.checkShare(tx, shareId)
      await this.checkCar(tx, shareId, dto.carId)
      const [row] = await tx
        .insert(fuelHabitsTable)
        .values({ shareId, ...dto })
        .returning()
      return toHabitDto(row)
    })
  }

  async updateHabit(id: string, dto: UpdateHabitDto): Promise<HabitDto> {
    return this.database.db.transaction(async (tx) => {
      const [habit] = await tx
        .select({ shareId: fuelHabitsTable.shareId })
        .from(fuelHabitsTable)
        .where(eq(fuelHabitsTable.id, id))
      if (!habit) throw new NotFoundException('Trip not found')
      if (dto.carId) await this.checkCar(tx, habit.shareId, dto.carId)
      const [row] = await tx
        .update(fuelHabitsTable)
        .set(dto)
        .where(eq(fuelHabitsTable.id, id))
        .returning()
      return toHabitDto(row)
    })
  }

  /** Removes a habit; the months shared out keep what they were. */
  async removeHabit(id: string): Promise<void> {
    const rows = await this.database.db
      .delete(fuelHabitsTable)
      .where(eq(fuelHabitsTable.id, id))
      .returning({ id: fuelHabitsTable.id })
    if (rows.length === 0) throw new NotFoundException('Trip not found')
  }

  /** « + trajet »: a habit made once more this month, maybe in the other car. */
  async addExtra(
    shareId: string,
    dto: ExtraTripInputDto,
    now: Date = new Date(),
  ): Promise<FuelMonthDto[]> {
    this.checkMonth(dto.month, now)
    const month = `${dto.month}-01`
    await this.database.db.transaction(async (tx) => {
      await this.checkShare(tx, shareId)
      const [habit] = await tx
        .select({ id: fuelHabitsTable.id })
        .from(fuelHabitsTable)
        .where(
          and(
            eq(fuelHabitsTable.id, dto.habitId),
            eq(fuelHabitsTable.shareId, shareId),
          ),
        )
      if (!habit) {
        throw new BadRequestException('habitId is not a trip of this share')
      }
      if (dto.carId) await this.checkCar(tx, shareId, dto.carId)
      await this.checkOpen(tx, shareId, month)
      await tx.insert(fuelTripExtrasTable).values({
        shareId,
        habitId: dto.habitId,
        month,
        carId: dto.carId ?? null,
      })
    })
    return this.fuel.months(shareId, now)
  }

  async removeExtra(id: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          shareId: fuelTripExtrasTable.shareId,
          month: fuelTripExtrasTable.month,
        })
        .from(fuelTripExtrasTable)
        .where(eq(fuelTripExtrasTable.id, id))
      if (!row) throw new NotFoundException('Trip not found')
      await this.checkOpen(tx, row.shareId, row.month)
      await tx.delete(fuelTripExtrasTable).where(eq(fuelTripExtrasTable.id, id))
    })
  }

  /** « Pas de voiture ce mois » for one of the two (twice: once). */
  async addAway(
    shareId: string,
    dto: AwayInputDto,
    now: Date = new Date(),
  ): Promise<FuelMonthDto[]> {
    this.checkMonth(dto.month, now)
    const month = `${dto.month}-01`
    await this.database.db.transaction(async (tx) => {
      await this.checkShare(tx, shareId)
      await this.checkOpen(tx, shareId, month)
      await tx
        .insert(fuelAwayMonthsTable)
        .values({ shareId, month, driver: dto.driver })
        .onConflictDoNothing()
    })
    return this.fuel.months(shareId, now)
  }

  async removeAway(id: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          shareId: fuelAwayMonthsTable.shareId,
          month: fuelAwayMonthsTable.month,
        })
        .from(fuelAwayMonthsTable)
        .where(eq(fuelAwayMonthsTable.id, id))
      if (!row) throw new NotFoundException('Not found')
      await this.checkOpen(tx, row.shareId, row.month)
      await tx.delete(fuelAwayMonthsTable).where(eq(fuelAwayMonthsTable.id, id))
    })
  }
}

function toHabitDto(row: typeof fuelHabitsTable.$inferSelect): HabitDto {
  return {
    id: row.id,
    name: row.name,
    driver: row.driver,
    carId: row.carId,
    km: row.km,
    timesPerMonth: row.timesPerMonth,
    tollCents: row.tollCents,
  }
}
