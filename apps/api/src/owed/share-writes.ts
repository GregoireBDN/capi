import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, inArray, ne, or, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import {
  categoriesTable,
  contactsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { parisToday } from '#/common/calendar'
import { sentEntry } from '#/database/sent-entry'
import type { ContactsService } from './contacts.service'
import type {
  CreateDebtDto,
  CreateSharesDto,
  ForgiveReceivableDto,
  RecurringShareInfo,
  ReplaceSharesDto,
  SetRecurringShareDto,
  ShareInputDto,
  UpdateReceivableDto,
} from './dto/owed.dto'
import type { LinkPendingDto } from './linked/linked.dto'
import {
  type LinkedService,
  SHARED_FORGIVE_MESSAGE,
} from './linked/linked.service'
import {
  type Executor,
  expenseLine,
  receivableRows,
  shareLine,
  type Tx,
} from './owed-store'
import { takeOver } from './line-by-hand'
import { usedOnLine } from './line-usage'
import { applyRecurringShares } from './recurring-shares'
import {
  SETTLED_SHARE_MESSAGE,
  SHARED_SHARE_MESSAGE,
} from '#/common/share-messages'
import { leftCents } from '#/common/receivable-state.rules'

/**
 * The writes of « Argent dû » on shares and debts (#359), each inside the
 * transaction `OwedService` opens: shares of an expense or income, debts
 * « Quelqu’un a payé pour moi », one item's changes, removal and letting go.
 */
export class ShareWrites {
  constructor(
    private readonly linked: LinkedService,
    private readonly contacts: ContactsService,
  ) {}

  async insertShares(tx: Tx, dto: CreateSharesDto): Promise<void> {
    const line = await shareLine(tx, dto.transactionId, dto.splitId)
    const contacts = await this.resolveShareContacts(tx, dto.shares)
    await takeOver(tx, line.transactionId, {
      replacing: contacts.map((contact) => contact.contactId),
    })
    const existing = await this.sharesOn(tx, line.transactionId)
    for (const { contactId } of contacts) {
      if (existing.some((share) => share.contactId === contactId)) {
        throw new ConflictException(
          'This person already has a share of this expense',
        )
      }
    }
    const total = contacts.reduce((sum, share) => sum + share.amountCents, 0)
    const used = await usedOnLine(tx, line)
    if (used + total > Math.abs(line.amountCents)) {
      throw new BadRequestException('The shares exceed the expense')
    }
    await tx.insert(receivablesTable).values(
      contacts.map((share) => ({
        direction: line.direction,
        transactionId: line.transactionId,
        splitId: line.splitId,
        contactId: share.contactId,
        amountCents: share.amountCents,
        note: dto.note ?? null,
      })),
    )
  }

  async linkPending(tx: Tx, dto: LinkPendingDto): Promise<string> {
    const claim = await this.linked.pendingClaim(tx, dto.claimId, true)
    const line = await expenseLine(tx, dto.transactionId, undefined)
    await takeOver(tx, line.transactionId, { replacing: [claim.contactId] })
    const existing = await this.sharesOn(tx, line.transactionId)
    if (existing.some((share) => share.contactId === claim.contactId)) {
      throw new ConflictException(
        'This person already has a share of this expense',
      )
    }
    const used = await usedOnLine(tx, line)
    if (used + claim.amountCents > Math.abs(line.amountCents)) {
      throw new BadRequestException('The shares exceed the expense')
    }
    const [share] = await tx
      .insert(receivablesTable)
      .values({
        direction: 'owed_to_me',
        transactionId: line.transactionId,
        splitId: line.splitId,
        contactId: claim.contactId,
        amountCents: claim.amountCents,
      })
      .returning({ id: receivablesTable.id })
    await this.linked.linkShare(tx, claim.id, share.id, dto.agree ?? true)
    return share.id
  }

  async replaceShares(
    tx: Tx,
    transactionId: string,
    dto: ReplaceSharesDto,
  ): Promise<void> {
    const line = await shareLine(tx, transactionId, dto.splitId)
    const contacts = await this.resolveShareContacts(tx, dto.shares)
    const existing = await receivableRows(
      tx,
      and(
        eq(receivablesTable.transactionId, transactionId),
        eq(receivablesTable.direction, line.direction),
        // What a shared category made on another part of the split stays
        // there (#1879); a share set by hand moves to the part given.
        or(
          sql`${receivablesTable.splitId} is not distinct from ${line.splitId}`,
          ne(receivablesTable.origin, 'category'),
        ),
      ),
    )
    const wanted = new Map(contacts.map((c) => [c.contactId, c.amountCents]))
    for (const row of existing) {
      const amount = wanted.get(row.contactId)
      if (amount === undefined) {
        if (row.repaidCents > 0 || row.forgivenCents > 0) {
          throw new ConflictException(SETTLED_SHARE_MESSAGE)
        }
      } else if (amount < row.repaidCents + row.forgivenCents) {
        throw new BadRequestException(
          'A share cannot be less than what was repaid and let go on it',
        )
      }
    }
    const total = contacts.reduce((sum, c) => sum + c.amountCents, 0)
    const otherUse = await usedOnLine(tx, line, { sharesToo: false })
    if (otherUse + total > Math.abs(line.amountCents)) {
      throw new BadRequestException('The shares exceed the expense')
    }
    const removed = existing.filter((row) => !wanted.has(row.contactId))
    if (removed.length > 0) {
      await tx.delete(receivablesTable).where(
        inArray(
          receivablesTable.id,
          removed.map((row) => row.id),
        ),
      )
    }
    for (const row of existing) {
      const amount = wanted.get(row.contactId)
      if (amount !== undefined && amount !== row.amountCents) {
        await tx
          .update(receivablesTable)
          .set({ amountCents: amount, splitId: line.splitId })
          .where(eq(receivablesTable.id, row.id))
      }
    }
    const added = contacts.filter(
      (c) => !existing.some((row) => row.contactId === c.contactId),
    )
    if (added.length > 0) {
      await tx.insert(receivablesTable).values(
        added.map((share) => ({
          direction: line.direction,
          transactionId,
          splitId: line.splitId,
          contactId: share.contactId,
          amountCents: share.amountCents,
        })),
      )
    }
    await takeOver(tx, transactionId)
  }

  async insertDebt(tx: Tx, dto: CreateDebtDto, now: Date): Promise<string> {
    // Sent again after a cut (#1936): noted once.
    const sent = dto.key ? await sentEntry(tx, dto.key) : undefined
    if (sent) return sent.id
    const contactId = await this.contacts.resolveContact(tx, dto)
    const [category] = await tx
      .select({
        id: categoriesTable.id,
        name: categoriesTable.name,
        kind: categoriesTable.kind,
      })
      .from(categoriesTable)
      .where(eq(categoriesTable.id, dto.categoryId))
    if (!category) {
      throw new BadRequestException('categoryId does not match any category')
    }
    if (category.kind !== 'expense') {
      throw new BadRequestException('categoryId must be an expense category')
    }
    const today = parisToday(now)
    const bookingDate = dto.bookingDate ?? today
    if (bookingDate > today) {
      throw new BadRequestException('bookingDate cannot be in the future')
    }
    const [row] = await tx
      .insert(transactionsTable)
      .values({
        accountId: null,
        paidByContactId: contactId,
        bookingDate,
        amountCents: -dto.partCents,
        rawLabel: dto.label ?? category.name,
        kind: 'expense',
        categoryId: category.id,
        needsReview: false,
        note: dto.note ?? null,
        manual: true,
        dedupeHash: `manual:${randomUUID()}`,
        captureKey: dto.key,
      })
      .returning({ id: transactionsTable.id })
    await tx.insert(receivablesTable).values({
      direction: 'i_owe',
      transactionId: row.id,
      contactId,
      amountCents: dto.partCents,
      billCents: dto.billCents,
    })
    return row.id
  }

  async updateReceivable(
    tx: Tx,
    id: string,
    dto: UpdateReceivableDto,
  ): Promise<void> {
    const [row] = await receivableRows(tx, eq(receivablesTable.id, id), {
      lock: true,
    })
    if (!row) throw new NotFoundException('Receivable not found')
    const set: Partial<typeof receivablesTable.$inferInsert> = {}
    if (dto.note !== undefined) set.note = dto.note
    if (dto.amountCents !== undefined && dto.amountCents !== row.amountCents) {
      if (dto.amountCents < row.repaidCents + row.forgivenCents) {
        throw new BadRequestException(
          'A share cannot be less than what was repaid and let go on it',
        )
      }
      if (row.direction === 'i_owe' && !row.income) {
        if (row.billCents !== null && dto.amountCents > row.billCents) {
          throw new BadRequestException('partCents cannot exceed billCents')
        }
        // The owner's part is the expense « Quelqu’un a payé pour moi » itself.
        await tx
          .update(transactionsTable)
          .set({ amountCents: -dto.amountCents })
          .where(eq(transactionsTable.id, row.transactionId))
      } else {
        const line = await shareLine(
          tx,
          row.transactionId,
          row.splitId ?? undefined,
        )
        const used = await usedOnLine(tx, line)
        if (
          used - row.amountCents + dto.amountCents >
          Math.abs(line.amountCents)
        ) {
          throw new BadRequestException('The shares exceed the expense')
        }
      }
      set.amountCents = dto.amountCents
      await takeOver(tx, row.transactionId)
    }
    if (Object.keys(set).length > 0) {
      await tx
        .update(receivablesTable)
        .set(set)
        .where(eq(receivablesTable.id, id))
    }
  }

  async deleteReceivable(tx: Tx, id: string): Promise<void> {
    const [row] = await receivableRows(tx, eq(receivablesTable.id, id), {
      lock: true,
    })
    if (!row) throw new NotFoundException('Receivable not found')
    if (row.repaidCents > 0 || row.forgivenCents > 0) {
      throw new ConflictException(SETTLED_SHARE_MESSAGE)
    }
    if (await this.linked.owesNotedClaimOn(tx, [id])) {
      throw new ConflictException(SHARED_SHARE_MESSAGE)
    }
    if (row.direction === 'i_owe' && !row.income) {
      await tx
        .delete(transactionsTable)
        .where(eq(transactionsTable.id, row.transactionId))
    } else {
      await tx.delete(receivablesTable).where(eq(receivablesTable.id, id))
      await takeOver(tx, row.transactionId)
    }
  }

  async forgive(
    tx: Tx,
    id: string,
    { dto, now }: { dto: ForgiveReceivableDto; now: Date },
  ): Promise<void> {
    const [row] = await receivableRows(tx, eq(receivablesTable.id, id), {
      lock: true,
    })
    if (!row) throw new NotFoundException('Receivable not found')
    await this.assertNotOwedClaim(tx, id, SHARED_FORGIVE_MESSAGE)
    const left = leftCents(row)
    if (left === 0) {
      throw new BadRequestException('Nothing left to let go')
    }
    const amount = dto.amountCents ?? left
    if (amount > left) {
      throw new BadRequestException('amountCents exceeds what is left')
    }
    await tx
      .update(receivablesTable)
      .set({
        forgivenCents: row.forgivenCents + amount,
        forgivenAt: now,
        forgivenNote:
          dto.note === undefined ? row.forgivenNote : (dto.note ?? null),
      })
      .where(eq(receivablesTable.id, id))
  }

  /** Refuses (409) to remove or let go the side of a claim the owner owes. */
  async assertNotOwedClaim(
    executor: Executor,
    receivableId: string,
    message: string,
  ): Promise<void> {
    if (await this.linked.owesClaimOn(executor, [receivableId])) {
      throw new ConflictException(message)
    }
  }

  private async sharesOn(tx: Tx, transactionId: string) {
    return tx
      .select({ contactId: receivablesTable.contactId })
      .from(receivablesTable)
      .where(eq(receivablesTable.transactionId, transactionId))
  }

  private async resolveShareContacts(
    tx: Tx,
    shares: ShareInputDto[],
  ): Promise<{ contactId: string; amountCents: number }[]> {
    const result: { contactId: string; amountCents: number }[] = []
    for (const share of shares) {
      const contactId = await this.contacts.resolveContact(tx, share)
      if (result.some((r) => r.contactId === contactId)) {
        throw new BadRequestException('A person is listed twice')
      }
      result.push({ contactId, amountCents: share.amountCents })
    }
    return result
  }

  /** Shares a confirmed recurring item from a month on (#930). */
  async shareRecurring(
    tx: Tx,
    itemId: string,
    { dto, now }: { dto: SetRecurringShareDto; now: Date },
  ): Promise<RecurringShareInfo> {
    const [item] = await tx
      .select()
      .from(recurringItemsTable)
      .where(eq(recurringItemsTable.id, itemId))
      .for('update')
    if (!item) throw new NotFoundException('Recurring item not found')
    if (item.status !== 'confirmed') {
      throw new BadRequestException(
        'Only a confirmed recurring item can be shared',
      )
    }
    if (dto.bps !== undefined && dto.amountCents !== undefined) {
      throw new BadRequestException('Give bps or amountCents, not both')
    }
    const contactId = await this.contacts.resolveContact(tx, dto)
    const from = dto.from ?? `${parisToday(now).slice(0, 7)}-01`
    const sameContact = item.shareContactId === contactId
    await tx
      .update(recurringItemsTable)
      .set({
        shareContactId: contactId,
        shareBps: dto.bps ?? null,
        shareAmountCents: dto.amountCents ?? null,
        shareFrom: from,
        justForMe: false,
        // Shared with someone new: every charge since `from` is looked at.
        shareAppliedAt:
          sameContact && item.shareFrom === from ? item.shareAppliedAt : null,
      })
      .where(eq(recurringItemsTable.id, itemId))
    await applyRecurringShares(tx, itemId)
    const [contact] = await tx
      .select({ name: contactsTable.name })
      .from(contactsTable)
      .where(eq(contactsTable.id, contactId))
    return {
      contactId,
      contactName: contact.name,
      bps: dto.bps ?? null,
      amountCents: dto.amountCents ?? null,
      from,
    }
  }
}

/** Stops sharing a recurring item; the shares already made stay. */
export async function clearRecurringShare(
  executor: Executor,
  itemId: string,
): Promise<void> {
  const updated = await executor
    .update(recurringItemsTable)
    .set({
      shareContactId: null,
      shareBps: null,
      shareAmountCents: null,
      shareFrom: null,
      shareAppliedAt: null,
    })
    .where(eq(recurringItemsTable.id, itemId))
    .returning({ id: recurringItemsTable.id })
  if (updated.length === 0) {
    throw new NotFoundException('Recurring item not found')
  }
}
