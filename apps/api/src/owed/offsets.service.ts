import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { receivableOffsetsTable, receivablesTable } from '#/database/schema'
import type {
  CreateOffsetDto,
  OffsetDto,
  OffsetProposalDto,
} from './dto/owed.dto'
import { LinkedService } from './linked/linked.service'
import { autoOffsetContacts, toOffset, writeOffset } from './auto-offset'
import { planOffset } from './offset'
import {
  type Db,
  receivableRows,
  type ReceivableRow,
  requireContact,
  syncLinked,
  type Tx,
  writeOwed,
} from './owed-store'
import { leftCents } from '#/common/receivable-state.rules'

export { toOffset }

/** Answered (409) when one side of an offset would be unlinked alone. */
export const OFFSET_PAYMENT_MESSAGE =
  'This repayment is one side of an offset: undo the offset instead'

/**
 * « Compenser » (#484): settles what a contact owes the owner against what
 * he owes them, as repayments without a transfer tied to one offset, and
 * « Toujours compenser » after a new item. Part of « Argent dû », built
 * by `OwedService` (#814).
 */
@Injectable()
export class OffsetsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly linked: LinkedService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  private write<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return writeOwed(this.database, this.linked, fn)
  }

  // --- Offsets (« Compenser », #484) ----------------------------------------

  /**
   * The offset to propose for one contact: the smaller of what they owe and
   * what the owner owes them, oldest items first; `amountCents` 0 when one
   * side is empty.
   */
  async offsetProposal(contactId: string): Promise<OffsetProposalDto> {
    const contact = await requireContact(this.db, contactId)
    const rows = await receivableRows(
      this.db,
      eq(receivablesTable.contactId, contactId),
    )
    return this.toProposal(contact, rows)
  }

  /**
   * « Compenser »: settles the same amount on each side of one contact, as
   * repayments without a transfer tied to one offset. With `items`, the ones
   * the owner ticked (both directions, the same total on each side, never
   * past what is left); without, the proposal. Changes no statistic.
   */
  async createOffset(
    contactId: string,
    dto: CreateOffsetDto,
    now: Date = new Date(),
  ): Promise<OffsetDto> {
    return this.write(async (tx) => {
      await requireContact(tx, contactId)
      const made = await writeOffset(tx, contactId, dto.items, now, false)
      if (!made) throw new BadRequestException('Nothing to offset')
      return made
    })
  }

  /**
   * « Annuler la compensation »: removes the offset and its repayments on
   * both sides together; each item is owed again as before.
   */
  async deleteOffset(id: string): Promise<void> {
    const deleted = await this.db
      .delete(receivableOffsetsTable)
      .where(eq(receivableOffsetsTable.id, id))
      .returning({ id: receivableOffsetsTable.id })
    if (deleted.length === 0) throw new NotFoundException('Offset not found')
    await syncLinked(this.database, this.linked, new Date())
  }

  /**
   * « Toujours compenser »: offsets what is open both ways for those of
   * `contactIds` who asked for it, after a new item (in the same database
   * transaction).
   */
  autoOffset(
    tx: Tx,
    contactIds: string[],
    now: Date = new Date(),
  ): Promise<void> {
    return autoOffsetContacts(tx, contactIds, now)
  }

  toProposal(
    contact: { id: string; name: string; alwaysOffset: boolean },
    rows: ReceivableRow[],
  ): OffsetProposalDto {
    const plan = planOffset(
      rows.map((row) => ({
        id: row.id,
        direction: row.direction,
        date: row.bookingDate,
        leftCents: leftCents(row),
      })),
    )
    return {
      contactId: contact.id,
      contactName: contact.name,
      alwaysOffset: contact.alwaysOffset,
      owedToMeCents: plan.owedToMeCents,
      iOweCents: plan.iOweCents,
      amountCents: plan.amountCents,
      items: plan.items,
    }
  }
}
