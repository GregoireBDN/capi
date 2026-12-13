import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { desc, eq, inArray } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import {
  contactsTable,
  receivableOffsetsTable,
  receivablesTable,
} from '#/database/schema'
import type { ReceivableDirection } from '#/database/schema/domain-enums'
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
  RepaymentSuggestionDto,
  ReplaceSharesDto,
  SetRecurringShareDto,
  UpdateContactDto,
  UpdateReceivableDto,
} from './dto/owed.dto'
import { RepaymentOptionsDto } from './dto/repayment-options.dto'
import type {
  ContactLinkInfoDto,
  LinkPendingDto,
  PendingClaimDto,
} from './linked/linked.dto'
import { LinkedService, SHARED_FORGIVE_MESSAGE } from './linked/linked.service'
import { OffsetsService, toOffset } from './offsets.service'
import {
  type Db,
  type Executor,
  receivableRows,
  type ReceivableRow,
  requireContact,
  sum,
  syncLinked,
  toReceivables,
  type Tx,
  writeOwed,
} from './owed-store'
import { sharedItemsOf } from './shared-items'
import { RepaymentsService, SUGGESTION_DAYS } from './repayments.service'
import { ExpectedService } from './expected.service'
import { leftCents } from '#/common/receivable-state'
import { clearRecurringShare, ShareWrites } from './share-writes'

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
    this.expectedRepayments = new ExpectedService(
      database,
      recurring,
      this.linked,
    )
    this.shareWrites = new ShareWrites(this.linked, this.offsets, this.contacts)
  }

  /** Contacts linked to Capi users and what is shared with them (#561). */
  private readonly linked: LinkedService
  private readonly offsets: OffsetsService
  private readonly contacts: ContactsService
  private readonly repayments: RepaymentsService
  /** Expected repayments and shares paid ahead (#1038). */
  readonly expectedRepayments: ExpectedService
  private readonly shareWrites: ShareWrites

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

  /**
   * What a transfer can repay, and for money in the person's shared charges
   * not booked yet that it can pay ahead (#1038).
   */
  async repaymentOptions(
    transactionId: string,
    {
      contactId,
      splitId,
      now = new Date(),
    }: { contactId?: string; splitId?: string; now?: Date } = {},
  ): Promise<RepaymentOptionsDto> {
    const ahead = await this.expectedRepayments.payableAhead(parisToday(now))
    const options = await this.repayments.repaymentOptions(transactionId, {
      contactId,
      splitId,
      aheadContactIds: [...new Set(ahead.map((item) => item.contactId))],
    })
    return {
      ...options,
      expected:
        options.direction === 'owed_to_me'
          ? ahead.filter((item) => item.contactId === options.contactId)
          : [],
      advances: await this.expectedRepayments.advancesOfTransfer(transactionId),
    }
  }

  /** Repayments to confirm, then shares paid ahead (#1038). */
  async repaymentSuggestions(now?: Date): Promise<RepaymentSuggestionDto[]> {
    const repayments = await this.repayments.repaymentSuggestions(now)
    const advances = await this.expectedRepayments.advanceSuggestions(
      SUGGESTION_DAYS,
      new Set(repayments.map((s) => s.transactionId)),
      now,
    )
    return [...repayments, ...advances]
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
    await this.write((tx) => this.shareWrites.insertShares(tx, dto))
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
    const id = await this.write((tx) => this.shareWrites.linkPending(tx, dto))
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
    await this.write((tx) =>
      this.shareWrites.replaceShares(tx, transactionId, dto),
    )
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
    const id = await this.write((tx) =>
      this.shareWrites.insertDebt(tx, dto, now),
    )
    return this.transactions.findOne(id)
  }

  // --- One item -------------------------------------------------------------

  async updateReceivable(
    id: string,
    dto: UpdateReceivableDto,
  ): Promise<ReceivableDto> {
    await this.write((tx) => this.shareWrites.updateReceivable(tx, id, dto))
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
    await this.write((tx) => this.shareWrites.deleteReceivable(tx, id))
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
    await this.write((tx) => this.shareWrites.forgive(tx, id, { dto, now }))
    return this.findReceivable(id)
  }

  /** « Réclamer à nouveau »: what was let go is owed again. */
  async unforgive(id: string): Promise<ReceivableDto> {
    await this.shareWrites.assertNotOwedClaim(
      this.db,
      id,
      SHARED_FORGIVE_MESSAGE,
    )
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
      ...(await this.expectedRepayments.ofContact(id, today)),
      sharedItems: await sharedItemsOf(this.db, contact, today),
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

  // --- Expected repayments and advances (`expected.service.ts`) -----------

  /**
   * A month's repayments expected from the recurring items shared with a
   * contact, from their booked charges and the ones still expected.
   */
  expected(
    month: string,
    today: string = parisToday(),
  ): Promise<ExpectedRepaymentDto[]> {
    return this.expectedRepayments.expected(month, today)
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
    return this.write((tx) =>
      this.shareWrites.shareRecurring(tx, itemId, { dto, now }),
    )
  }

  /** Stops sharing a recurring item; the shares already made stay. */
  clearRecurringShare(itemId: string): Promise<void> {
    return clearRecurringShare(this.db, itemId)
  }

  // --- Helpers --------------------------------------------------------------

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
}
