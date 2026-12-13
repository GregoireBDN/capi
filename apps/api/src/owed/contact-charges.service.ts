import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { eq } from 'drizzle-orm'
import {
  addDays,
  addMonths,
  dayOfMonth,
  isLastDayOfMonth,
  parisToday,
} from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import { categoriesTable, contactChargesTable } from '#/database/schema'
import { expectedNameCopies } from '#/database/name-copies'
import { debtDedupeHash, writeDueContactCharges } from './contact-charges'
import { ContactsService } from './contacts.service'
import type {
  ContactChargeDto,
  CreateContactChargeDto,
} from './dto/contact-charge.dto'
import { LinkedService } from './linked/linked.service'
import { OffsetsService } from './offsets.service'
import { type Tx, writeOwed } from './owed-store'

/** How far ahead a monthly charge may start (#1036). */
export const CHARGE_START_MAX_MONTHS = 12

/**
 * Charges a contact pays every month (#1027): « Quelqu’un a payé pour moi »
 * once, then again on that day each month, written by Capi
 * (`writeDueContactCharges`, run by `ContactChargesJob`). Never logs a name
 * or an amount.
 */
@Injectable()
export class ContactChargesService {
  private readonly offsets: OffsetsService
  private readonly contacts: ContactsService

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LinkedService) private readonly linked: LinkedService,
  ) {
    this.offsets = new OffsetsService(database, linked)
    this.contacts = new ContactsService(database, linked, this.offsets)
  }

  private write<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return writeOwed(this.database, this.linked, fn)
  }

  /**
   * Notes the debt of `bookingDate` and repeats it on that day every month
   * (the last day when it is one), until stopped. A `bookingDate` ahead (at
   * most `CHARGE_START_MAX_MONTHS` months, #1036) writes nothing now: the
   * job writes the first debt on that day.
   */
  async create(
    dto: CreateContactChargeDto,
    now: Date = new Date(),
  ): Promise<ContactChargeDto> {
    if (dto.partCents > dto.billCents) {
      throw new BadRequestException('partCents cannot exceed billCents')
    }
    const today = parisToday(now)
    const startsOn = dto.bookingDate ?? today
    if (startsOn > addMonths(today, CHARGE_START_MAX_MONTHS)) {
      throw new BadRequestException(
        `bookingDate cannot be more than ${CHARGE_START_MAX_MONTHS} months ahead`,
      )
    }
    return this.write(async (tx) => {
      const contactId = await this.contacts.resolveContact(tx, dto)
      const [category] = await tx
        .select({ name: categoriesTable.name, kind: categoriesTable.kind })
        .from(categoriesTable)
        .where(eq(categoriesTable.id, dto.categoryId))
      if (!category) {
        throw new BadRequestException('categoryId does not match any category')
      }
      if (category.kind !== 'expense') {
        throw new BadRequestException('categoryId must be an expense category')
      }
      const name = dto.label ?? category.name
      const [row] = await tx
        .insert(contactChargesTable)
        .values({
          contactId,
          name,
          ...expectedNameCopies(name),
          categoryId: dto.categoryId,
          billCents: dto.billCents,
          partCents: dto.partCents,
          dayOfMonth: isLastDayOfMonth(startsOn) ? 31 : dayOfMonth(startsOn),
          startsOn,
        })
        .returning()
      await writeDueContactCharges(tx, {
        today,
        dedupeHash: debtDedupeHash,
        chargeId: row.id,
      })
      await this.offsets.autoOffset(tx, [contactId], now)
      return toDto(row)
    })
  }

  /**
   * « Arrêter »: no debt after today. Those already written stay (#438),
   * removed one by one like any « payé pour moi ». A charge that has not
   * started yet (#1036) wrote nothing: it is deleted, and answers ending
   * on its start day.
   */
  async stop(id: string, now: Date = new Date()): Promise<ContactChargeDto> {
    const endedOn = addDays(parisToday(now), 1)
    return this.write(async (tx) => {
      const [row] = await tx
        .select()
        .from(contactChargesTable)
        .where(eq(contactChargesTable.id, id))
        .for('update')
      if (!row) throw new NotFoundException('Monthly charge not found')
      if (row.startsOn >= endedOn && row.chargedThrough === null) {
        await tx
          .delete(contactChargesTable)
          .where(eq(contactChargesTable.id, id))
        return toDto({ ...row, endedOn: row.startsOn })
      }
      if (row.endedOn !== null && row.endedOn <= endedOn) return toDto(row)
      const [stopped] = await tx
        .update(contactChargesTable)
        .set({ endedOn })
        .where(eq(contactChargesTable.id, id))
        .returning()
      return toDto(stopped)
    })
  }
}

function toDto(row: typeof contactChargesTable.$inferSelect): ContactChargeDto {
  return {
    id: row.id,
    contactId: row.contactId,
    name: row.name,
    billCents: row.billCents,
    partCents: row.partCents,
    dayOfMonth: row.dayOfMonth,
    startsOn: row.startsOn,
    endedOn: row.endedOn,
  }
}
