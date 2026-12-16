import { BadRequestException } from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import {
  contactsTable,
  receivableOffsetsTable,
  receivablePaymentsTable,
  receivablesTable,
} from '#/database/schema'
import type { OffsetDto } from './dto/owed.dto'
import { planOffset } from './offset'
import { receivableRows, type Tx } from './owed-store'
import { leftCents } from '#/common/receivable-state.rules'

/**
 * « Toujours compenser » (#484): offsets what is open both ways for those
 * of `contactIds` who asked for it, after a new item (in the same database
 * transaction). A plain function so the recurring detection can call it
 * for the incomes it shares (#950).
 */
export async function autoOffsetContacts(
  tx: Tx,
  contactIds: string[],
  now: Date = new Date(),
): Promise<void> {
  if (contactIds.length === 0) return
  const automatic = await tx
    .select({ id: contactsTable.id })
    .from(contactsTable)
    .where(
      and(
        inArray(contactsTable.id, [...new Set(contactIds)]),
        eq(contactsTable.alwaysOffset, true),
      ),
    )
  for (const { id } of automatic) {
    await writeOffset(tx, id, undefined, now, true)
  }
}

/** Writes one offset; null when there is nothing to offset. */
export async function writeOffset(
  tx: Tx,
  contactId: string,
  ticked: { receivableId: string; amountCents: number }[] | undefined,
  now: Date,
  automatic: boolean,
): Promise<OffsetDto | null> {
  const rows = await receivableRows(
    tx,
    eq(receivablesTable.contactId, contactId),
    { lock: true },
  )
  let items: { receivableId: string; amountCents: number }[]
  let amountCents: number
  if (ticked === undefined) {
    const plan = planOffset(
      rows.map((row) => ({
        id: row.id,
        direction: row.direction,
        date: row.bookingDate,
        leftCents: leftCents(row),
      })),
    )
    if (plan.amountCents === 0) return null
    items = plan.items
    amountCents = plan.amountCents
  } else {
    const ids = ticked.map((item) => item.receivableId)
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('An item is listed twice')
    }
    const byId = new Map(rows.map((row) => [row.id, row]))
    const sides = { owed_to_me: 0, i_owe: 0 }
    for (const item of ticked) {
      const row = byId.get(item.receivableId)
      if (!row) {
        throw new BadRequestException(
          'An offset settles items of this contact only',
        )
      }
      if (item.amountCents > leftCents(row)) {
        throw new BadRequestException(
          'The offset exceeds what is left on an item',
        )
      }
      sides[row.direction] += item.amountCents
    }
    if (sides.owed_to_me !== sides.i_owe || sides.owed_to_me === 0) {
      throw new BadRequestException(
        'An offset settles the same amount on each side',
      )
    }
    items = ticked
    amountCents = sides.owed_to_me
  }
  const offsetOn = parisToday(now)
  const [made] = await tx
    .insert(receivableOffsetsTable)
    .values({ contactId, amountCents, offsetOn, automatic })
    .returning()
  await tx.insert(receivablePaymentsTable).values(
    items.map((item) => ({
      receivableId: item.receivableId,
      amountCents: item.amountCents,
      paidOn: offsetOn,
      offsetId: made.id,
    })),
  )
  return toOffset(made)
}

export function toOffset(
  row: typeof receivableOffsetsTable.$inferSelect,
): OffsetDto {
  return {
    id: row.id,
    contactId: row.contactId,
    amountCents: row.amountCents,
    offsetOn: row.offsetOn,
    automatic: row.automatic,
  }
}
