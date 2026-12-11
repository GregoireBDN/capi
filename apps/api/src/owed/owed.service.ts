import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { DatabaseService } from '#/database/database.service'
import { monthlyEquivalentCents } from '#/recurring/detect'
import { prepaidMonthlyCents } from '#/recurring/prepaid'
import { byName } from '#/recurring/recurring-text'
import {
  categoriesTable,
  contactsTable,
  receivableOffsetsTable,
  receivablesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import type {
  ReceivableDirection,
  RecurringCadence,
} from '#/database/schema/domain-enums'
import { daysBetween, parisToday } from '#/common/calendar'
import { RecurringService } from '#/recurring/recurring.service'
import type { TransactionDto } from '#/transactions/dto/transaction.dto'
import { TransactionsService } from '#/transactions/transactions.service'
import { ContactsService } from './contacts.service'
import type {
  ContactDirectionDto,
  ContactDto,
  ContactOwedDto,
  CreateContactDto,
  CreateDebtDto,
  CreateOffsetDto,
  CreateSharesDto,
  ExpectedRepaymentDto,
  ForgiveReceivableDto,
  LinkRepaymentDto,
  LinkRepaymentResultDto,
  OffsetDto,
  OffsetProposalDto,
  OwedContactRowDto,
  OwedListDto,
  OwedSummaryDto,
  ReceivableDto,
  RecurringShareInfoDto,
  RepaymentOptionsDto,
  RepaymentSuggestionDto,
  ReplaceSharesDto,
  SetRecurringShareDto,
  ShareInputDto,
  UpdateContactDto,
  UpdateReceivableDto,
} from './dto/owed.dto'
import {
  type ChargeReceivable,
  expectedRepayments,
  type SharedRecurringItem,
} from './expected'
import type {
  ContactLinkInfoDto,
  LinkPendingDto,
  PendingClaimDto,
} from './linked/linked.dto'
import {
  LinkedService,
  SHARED_FORGIVE_MESSAGE,
  SHARED_SHARE_MESSAGE,
} from './linked/linked.service'
import { OffsetsService, toOffset } from './offsets.service'
import {
  type Db,
  type Executor,
  expenseLine,
  shareLine,
  receivableRows,
  type ReceivableRow,
  requireContact,
  sum,
  syncLinked,
  toReceivables,
  type Tx,
  usedOnLine,
  writeOwed,
} from './owed-store'
import { applyRecurringShares } from './recurring-shares'
import { recurringShareOf } from './shares'
import { RepaymentsService } from './repayments.service'
import { SETTLED_SHARE_MESSAGE } from './settled'
import { leftCents } from './state'

export { OFFSET_PAYMENT_MESSAGE } from './offsets.service'
export { SUGGESTION_DAYS } from './repayments.service'

/**
 * Money owed between the owner and the people around him (#359): contacts,
 * what they owe him on the expenses he advanced (`owed_to_me`), what he owes
 * them on the expenses they paid for him (`i_owe`, « Quelqu’un a payé pour moi »), and
 * the repayments linked to them. States are computed, nothing is deleted
 * when a debt is settled or let go. Statistics read the owner's part through
 * the `transaction_lines` view; names, labels and amounts are never logged.
 *
 * The one entry point of « Argent dû » (#814): shares, debts, the lists and
 * shared recurring items live here; contacts, repayments and offsets in
 * their own services, reached through the methods below.
 */
@Injectable()
export class OwedService {
  constructor(
    private readonly database: DatabaseService,
    private readonly transactions: TransactionsService,
    private readonly recurring: RecurringService,
    linked?: LinkedService,
  ) {
    this.linked = linked ?? new LinkedService(database)
    this.offsets = new OffsetsService(database, this.linked)
    this.contacts = new ContactsService(database, this.linked, this.offsets)
    this.repayments = new RepaymentsService(database, this.linked)
  }

  /** Contacts linked to Capi users and what is shared with them (#561). */
  private readonly linked: LinkedService
  private readonly offsets: OffsetsService
  private readonly contacts: ContactsService
  private readonly repayments: RepaymentsService

  private get db(): Db {
    return this.database.db
  }

  private write<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return writeOwed(this.database, this.linked, fn)
  }

  // --- Contacts (`contacts.service.ts`) --------------------------------------

  listContacts(includeArchived = false): Promise<ContactDto[]> {
    return this.contacts.listContacts(includeArchived)
  }

  createContact(dto: CreateContactDto): Promise<ContactDto> {
    return this.contacts.createContact(dto)
  }

  updateContact(id: string, dto: UpdateContactDto): Promise<ContactDto> {
    return this.contacts.updateContact(id, dto)
  }

  deleteContact(id: string): Promise<void> {
    return this.contacts.deleteContact(id)
  }

  // --- Repayments (`repayments.service.ts`) ----------------------------------

  linkRepayment(
    dto: LinkRepaymentDto,
    now?: Date,
  ): Promise<LinkRepaymentResultDto> {
    return this.repayments.linkRepayment(dto, now)
  }

  deletePayment(id: string): Promise<void> {
    return this.repayments.deletePayment(id)
  }

  repaymentOptions(
    transactionId: string,
    contactId?: string,
    splitId?: string,
  ): Promise<RepaymentOptionsDto> {
    return this.repayments.repaymentOptions(transactionId, contactId, splitId)
  }

  repaymentSuggestions(now?: Date): Promise<RepaymentSuggestionDto[]> {
    return this.repayments.repaymentSuggestions(now)
  }

  settlementFigures(executor?: Executor) {
    return this.repayments.settlementFigures(executor)
  }

  repaymentsOverTransfer(executor?: Executor) {
    return this.repayments.repaymentsOverTransfer(executor)
  }

  // --- Offsets (`offsets.service.ts`) ----------------------------------------

  offsetProposal(contactId: string): Promise<OffsetProposalDto> {
    return this.offsets.offsetProposal(contactId)
  }

  createOffset(
    contactId: string,
    dto: CreateOffsetDto,
    now?: Date,
  ): Promise<OffsetDto> {
    return this.offsets.createOffset(contactId, dto, now)
  }

  deleteOffset(id: string): Promise<void> {
    return this.offsets.deleteOffset(id)
  }

  // --- Owed to me: shares of an expense -------------------------------------

  /**
   * Adds what each person owes on an expense the owner paid (`owed_to_me`),
   * or their part of an income he received (`i_owe`, #950). 409 when one of them already has a share of it; 400 when the shares
   * would exceed the expense.
   */
  async createShares(dto: CreateSharesDto): Promise<TransactionDto> {
    await this.write(async (tx) => {
      const line = await shareLine(tx, dto.transactionId, dto.splitId)
      const contacts = await this.resolveShareContacts(tx, dto.shares)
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
      await this.offsets.autoOffset(
        tx,
        contacts.map((c) => c.contactId),
      )
    })
    return this.transactions.findOne(dto.transactionId)
  }

  /**
   * Links what a linked person noted as owed to the owner (« X a payé pour
   * moi », #705) to one of his expenses: a share of that expense for his
   * contact for them, of the claim's amount, and « D’accord » unless
   * `agree` is false. 409 when that person already has a share of it; 400
   * when it no longer fits.
   */
  async linkPending(dto: LinkPendingDto): Promise<ReceivableDto> {
    const id = await this.write(async (tx) => {
      const claim = await this.linked.pendingClaim(tx, dto.claimId, true)
      const line = await expenseLine(tx, dto.transactionId, undefined)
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
      await this.offsets.autoOffset(tx, [claim.contactId])
      return share.id
    })
    return this.findReceivable(id)
  }

  /**
   * Sets everyone an expense is shared with (« J’ai payé pour quelqu’un »),
   * or an income (« Partager ce revenu », #950, what the owner owes them on
   * it): listed people
   * get or keep a share of that amount, the others lose theirs. A share
   * cannot go below what was repaid on it, and one partly repaid or let go
   * cannot be removed (409).
   */
  async replaceShares(
    transactionId: string,
    dto: ReplaceSharesDto,
  ): Promise<TransactionDto> {
    await this.write(async (tx) => {
      const line = await shareLine(tx, transactionId, dto.splitId)
      const contacts = await this.resolveShareContacts(tx, dto.shares)
      const existing = await receivableRows(
        tx,
        and(
          eq(receivablesTable.transactionId, transactionId),
          eq(receivablesTable.direction, line.direction),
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
      await this.offsets.autoOffset(
        tx,
        contacts.map((c) => c.contactId),
      )
    })
    return this.transactions.findOne(transactionId)
  }

  // --- I owe: « Quelqu’un a payé pour moi » ---------------------------------------------

  /**
   * Notes an expense a contact paid for the owner (« Quelqu’un a payé pour moi »): a
   * manual expense without an account holding his part, in its category on
   * its day, and the `i_owe` receivable of that part (the bill kept beside).
   */
  async createDebt(
    dto: CreateDebtDto,
    now: Date = new Date(),
  ): Promise<TransactionDto> {
    if (dto.partCents > dto.billCents) {
      throw new BadRequestException('partCents cannot exceed billCents')
    }
    const id = await this.write(async (tx) => {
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
        })
        .returning({ id: transactionsTable.id })
      await tx.insert(receivablesTable).values({
        direction: 'i_owe',
        transactionId: row.id,
        contactId,
        amountCents: dto.partCents,
        billCents: dto.billCents,
      })
      await this.offsets.autoOffset(tx, [contactId], now)
      return row.id
    })
    return this.transactions.findOne(id)
  }

  // --- One item -------------------------------------------------------------

  async updateReceivable(
    id: string,
    dto: UpdateReceivableDto,
  ): Promise<ReceivableDto> {
    await this.write(async (tx) => {
      const [row] = await receivableRows(tx, eq(receivablesTable.id, id), {
        lock: true,
      })
      if (!row) throw new NotFoundException('Receivable not found')
      const set: Partial<typeof receivablesTable.$inferInsert> = {}
      if (dto.note !== undefined) set.note = dto.note
      if (
        dto.amountCents !== undefined &&
        dto.amountCents !== row.amountCents
      ) {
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
      }
      if (Object.keys(set).length > 0) {
        await tx
          .update(receivablesTable)
          .set(set)
          .where(eq(receivablesTable.id, id))
      }
    })
    return this.findReceivable(id)
  }

  /**
   * Removes an item. What the owner owes goes with its expense « Payé pour
   * moi » (his part of an income he shares, #950, leaves the income as it
   * is); a share of an expense the owner paid leaves the expense as it is.
   * One repaid, even partly, or let go is refused (409, #438): its
   * repayments would silently count as income (or spending).
   */
  async deleteReceivable(id: string): Promise<void> {
    await this.write(async (tx) => {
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
      }
    })
  }

  /**
   * « Je ne me fais pas rembourser » (or « … ne veut pas être remboursé »):
   * lets go `amountCents` of what is left, everything left by default, and
   * the rest is still claimed (#437). Letting go again adds to the part let
   * go; its day is the latest, its note the latest given. The item stays in
   * the history.
   */
  async forgive(
    id: string,
    dto: ForgiveReceivableDto,
    now: Date = new Date(),
  ): Promise<ReceivableDto> {
    await this.write(async (tx) => {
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
    })
    return this.findReceivable(id)
  }

  /** « Réclamer à nouveau »: what was let go is owed again. */
  async unforgive(id: string): Promise<ReceivableDto> {
    await this.assertNotOwedClaim(this.db, id, SHARED_FORGIVE_MESSAGE)
    const [row] = await this.db
      .update(receivablesTable)
      .set({ forgivenCents: 0, forgivenAt: null, forgivenNote: null })
      .where(eq(receivablesTable.id, id))
      .returning({ id: receivablesTable.id })
    if (!row) throw new NotFoundException('Receivable not found')
    await syncLinked(this.database, this.linked, new Date())
    return this.findReceivable(id)
  }

  /** « Dépenses partagées »: both lists, per person, and this month's expected. */
  async summary(now: Date = new Date()): Promise<OwedSummaryDto> {
    const today = parisToday(now)
    const month = today.slice(0, 7)
    await syncLinked(this.database, this.linked, now)
    const [rows, contacts, expected, links, linkRequests, fresh, pending] =
      await Promise.all([
        receivableRows(this.db),
        this.db.select().from(contactsTable),
        this.expected(month, today),
        this.linked.linksOf(this.db),
        this.linked.incoming(this.db),
        this.linked.newByContact(this.db),
        this.linked.pending(this.db),
      ])
    const linked = { links, fresh, pending }
    const names = new Map(contacts.map((c) => [c.id, c.name]))
    const net = new Map<string, number>()
    for (const row of rows) {
      const sign = row.direction === 'owed_to_me' ? 1 : -1
      net.set(
        row.contactId,
        (net.get(row.contactId) ?? 0) + sign * leftCents(row),
      )
    }
    const offers = contacts
      .map((contact) =>
        this.offsets.toProposal(
          contact,
          rows.filter((row) => row.contactId === contact.id),
        ),
      )
      .filter((offer) => offer.amountCents > 0)
      .sort(
        (a, b) =>
          b.amountCents - a.amountCents ||
          a.contactName.localeCompare(b.contactName, 'fr'),
      )
    return {
      today,
      month,
      owedToMe: this.list(rows, 'owed_to_me', names, today, net, linked),
      iOwe: this.list(rows, 'i_owe', names, today, net, linked),
      expected,
      offers,
      linkRequests,
    }
  }

  async contactOwed(
    id: string,
    now: Date = new Date(),
  ): Promise<ContactOwedDto> {
    const today = parisToday(now)
    const contact = await requireContact(this.db, id)
    await syncLinked(this.database, this.linked, now)
    const rows = await receivableRows(
      this.db,
      eq(receivablesTable.contactId, id),
    )
    const items = await toReceivables(this.linked, this.db, rows)
    const pending = await this.linked.pending(this.db, id)
    const pendingCents = sum(pending.map((claim) => claim.amountCents))
    const direction = (d: ReceivableDirection): ContactDirectionDto => {
      const mine = items.filter((item) => item.direction === d)
      const waiting = d === 'owed_to_me' ? pendingCents : 0
      return {
        totals: {
          totalCents: sum(mine.map((item) => item.amountCents)) + waiting,
          repaidCents: sum(mine.map((item) => item.repaidCents)),
          forgivenCents: sum(mine.map((item) => item.forgivenCents)),
          openCents: sum(mine.map((item) => item.leftCents)) + waiting,
        },
        open: mine
          .filter((item) => item.state === 'open')
          .sort(
            (a, b) =>
              a.bookingDate.localeCompare(b.bookingDate) ||
              a.id.localeCompare(b.id),
          ),
        history: mine
          .filter((item) => item.state !== 'open')
          .sort(
            (a, b) =>
              b.bookingDate.localeCompare(a.bookingDate) ||
              b.id.localeCompare(a.id),
          ),
      }
    }
    const shared = await this.db
      .select({
        id: recurringItemsTable.id,
        name: recurringItemsTable.name,
        bps: recurringItemsTable.shareBps,
        amountCents: recurringItemsTable.shareAmountCents,
        from: recurringItemsTable.shareFrom,
        direction: recurringItemsTable.direction,
        chargeCents:
          sql<number>`coalesce(${recurringItemsTable.amountCents}, ${recurringItemsTable.typicalAmountCents})`.mapWith(
            Number,
          ),
        cadence: recurringItemsTable.cadence,
        cadenceOverride: recurringItemsTable.cadenceOverride,
        termMonths: recurringItemsTable.termMonths,
        categoryColor: categoriesTable.color,
      })
      .from(recurringItemsTable)
      .leftJoin(
        categoriesTable,
        eq(categoriesTable.id, recurringItemsTable.categoryId),
      )
      .where(eq(recurringItemsTable.shareContactId, id))
    // Names are under the user's key (#839): sorted here, not in SQL.
    shared.sort(byName)
    const balances = new Map([
      [
        id,
        {
          owedToMe:
            sum(
              items
                .filter((item) => item.direction === 'owed_to_me')
                .map((item) => item.leftCents),
            ) + pendingCents,
          iOwe: sum(
            items
              .filter((item) => item.direction === 'i_owe')
              .map((item) => item.leftCents),
          ),
        },
      ],
    ])
    const offsets = await this.db
      .select()
      .from(receivableOffsetsTable)
      .where(eq(receivableOffsetsTable.contactId, id))
      .orderBy(
        desc(receivableOffsetsTable.offsetOn),
        desc(receivableOffsetsTable.createdAt),
        desc(receivableOffsetsTable.id),
      )
    const offer = this.offsets.toProposal(contact, rows)
    return {
      contact: this.contacts.toContact(
        contact,
        balances,
        await this.linked.linksOf(this.db),
      ),
      offsets: offsets.map(toOffset),
      offer: offer.amountCents > 0 ? offer : null,
      owedToMe: direction('owed_to_me'),
      pendingClaims: pending,
      iOwe: direction('i_owe'),
      expected: (await this.expected(today.slice(0, 7), today)).filter(
        (item) => item.contactId === id,
      ),
      sharedItems: shared.map((item) => ({
        recurringItemId: item.id,
        name: item.name,
        direction: item.direction,
        categoryColor: item.categoryColor,
        monthlyCents: sharedMonthlyCents(item),
        share: {
          contactId: id,
          contactName: contact.name,
          bps: item.bps,
          amountCents: item.amountCents,
          from: item.from!,
        },
      })),
    }
  }

  async findReceivable(id: string): Promise<ReceivableDto> {
    const rows = await receivableRows(this.db, eq(receivablesTable.id, id))
    if (rows.length === 0) throw new NotFoundException('Receivable not found')
    const [item] = await toReceivables(this.linked, this.db, rows)
    return item
  }

  /** Items of some expenses (a page of transactions), by expense. */
  async receivablesOf(transactionIds: string[]): Promise<ReceivableDto[]> {
    if (transactionIds.length === 0) return []
    return toReceivables(
      this.linked,
      this.db,
      await receivableRows(
        this.db,
        inArray(receivablesTable.transactionId, transactionIds),
      ),
    )
  }

  /**
   * This month's repayments expected from the recurring items shared with a
   * contact, from their booked charges and the ones still expected.
   */
  async expected(
    month: string,
    today: string = parisToday(),
  ): Promise<ExpectedRepaymentDto[]> {
    const shared = await this.db
      .select({
        id: recurringItemsTable.id,
        contactId: recurringItemsTable.shareContactId,
        bps: recurringItemsTable.shareBps,
        amountCents: recurringItemsTable.shareAmountCents,
        from: recurringItemsTable.shareFrom,
        contactName: contactsTable.name,
        repaymentDay: contactsTable.repaymentDay,
      })
      .from(recurringItemsTable)
      .innerJoin(
        contactsTable,
        eq(contactsTable.id, recurringItemsTable.shareContactId),
      )
      .where(eq(recurringItemsTable.status, 'confirmed'))
    if (shared.length === 0) return []
    const byId = new Map(shared.map((item) => [item.id, item]))
    const items = (await this.recurring.list('confirmed', today))
      .filter((item) => byId.has(item.id) && item.direction === 'debit')
      .map((item): SharedRecurringItem => {
        const share = byId.get(item.id)!
        return {
          id: item.id,
          name: item.name,
          accountId: item.accountId,
          contactId: share.contactId!,
          contactName: share.contactName,
          repaymentDay: share.repaymentDay,
          share: { bps: share.bps, amountCents: share.amountCents },
          shareFrom: share.from!,
          typicalAmountCents: item.typicalAmountCents,
          nextExpectedDate: item.nextExpectedDate,
          active: item.active,
          endedOn: item.endedOn,
          occurrences: item.occurrences,
        }
      })
    const transactionIds = items.flatMap((item) =>
      item.occurrences
        .filter((o) => o.date.startsWith(month))
        .map((o) => o.transactionId),
    )
    const receivables =
      transactionIds.length === 0
        ? []
        : await receivableRows(
            this.db,
            and(
              inArray(receivablesTable.transactionId, transactionIds),
              eq(receivablesTable.direction, 'owed_to_me'),
            ),
          )
    const byCharge = new Map<string, ChargeReceivable>(
      receivables.map((row) => [
        `${row.transactionId}|${row.contactId}`,
        {
          id: row.id,
          amountCents: row.amountCents,
          repaidCents: row.repaidCents,
          forgivenCents: row.forgivenCents,
        },
      ]),
    )
    return expectedRepayments(items, month, (transactionId, contactId) =>
      byCharge.get(`${transactionId}|${contactId}`),
    )
  }

  // --- Recurring items shared with a contact ---------------------------------

  /**
   * Shares a confirmed recurring debit with a contact (the partner case):
   * each charge booked from `from` on gets their receivable, unless it has
   * a share of its own. A recurring credit too (#950): each income gets
   * what the owner owes them on it. Changing the share changes later charges only.
   */
  async setRecurringShare(
    itemId: string,
    dto: SetRecurringShareDto,
    now: Date = new Date(),
  ): Promise<RecurringShareInfoDto> {
    return this.write(async (tx) => {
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
    })
  }

  /** Stops sharing a recurring item; the shares already made stay. */
  async clearRecurringShare(itemId: string): Promise<void> {
    const updated = await this.db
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

  // --- Helpers --------------------------------------------------------------

  /** Refuses (409) to remove or let go the side of a claim the owner owes. */
  private async assertNotOwedClaim(
    executor: Executor,
    receivableId: string,
    message: string,
  ): Promise<void> {
    if (await this.linked.owesClaimOn(executor, [receivableId])) {
      throw new ConflictException(message)
    }
  }

  private list(
    rows: ReceivableRow[],
    direction: ReceivableDirection,
    names: Map<string, string>,
    today: string,
    net: Map<string, number>,
    linked: {
      links: Map<string, ContactLinkInfoDto>
      fresh: Map<string, number>
      pending: PendingClaimDto[]
    },
  ): OwedListDto {
    const byContact = new Map<string, ReceivableRow[]>()
    for (const row of rows) {
      if (row.direction !== direction) continue
      const list = byContact.get(row.contactId) ?? []
      list.push(row)
      byContact.set(row.contactId, list)
    }
    // Noted for the owner by a linked person, not linked to an expense of
    // his yet (#705): owed to him all the same.
    const pending = new Map<string, PendingClaimDto[]>()
    if (direction === 'owed_to_me') {
      for (const claim of linked.pending) {
        pending.set(claim.contactId, [
          ...(pending.get(claim.contactId) ?? []),
          claim,
        ])
        if (!byContact.has(claim.contactId)) byContact.set(claim.contactId, [])
      }
    }
    const contacts: OwedContactRowDto[] = []
    const settled: OwedContactRowDto[] = []
    for (const [contactId, items] of byContact) {
      const open = items.filter((row) => leftCents(row) > 0)
      const waiting = pending.get(contactId) ?? []
      const oldest =
        [
          ...open.map((row) => row.bookingDate),
          ...waiting.map((claim) => claim.bookedOn),
        ].sort()[0] ?? null
      const entry = {
        contactId,
        name: names.get(contactId) ?? '',
        owedCents:
          sum(open.map(leftCents)) +
          sum(waiting.map((claim) => claim.amountCents)),
        openCount: open.length + waiting.length,
        oldestOpenDate: oldest,
        oldestOpenDays: oldest === null ? null : daysBetween(oldest, today),
        netCents: net.get(contactId) ?? 0,
        linked: linked.links.get(contactId)?.state === 'linked',
        newCount: linked.fresh.get(contactId) ?? 0,
      }
      ;(entry.owedCents > 0 ? contacts : settled).push(entry)
    }
    contacts.sort(
      (a, b) => b.owedCents - a.owedCents || a.name.localeCompare(b.name, 'fr'),
    )
    settled.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
    return {
      totalCents: sum(contacts.map((c) => c.owedCents)),
      contacts,
      settled,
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
}

/**
 * The contact's part of a shared recurring item, as a monthly figure: its
 * share of one charge (the owner's amount, else the typical one), spread
 * over the item's cadence or prepaid term.
 */
function sharedMonthlyCents(item: {
  bps: number | null
  amountCents: number | null
  chargeCents: number
  cadence: RecurringCadence
  cadenceOverride: RecurringCadence | null
  termMonths: number | null
}): number {
  const part = recurringShareOf(item.chargeCents, item)
  return item.termMonths !== null
    ? prepaidMonthlyCents(part, item.termMonths)
    : monthlyEquivalentCents(part, item.cadenceOverride ?? item.cadence)
}
