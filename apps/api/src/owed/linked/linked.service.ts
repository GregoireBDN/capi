import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, gte, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { randomUUID } from 'node:crypto'
import { DatabaseService } from '#/database/database.service'
import { sealShared } from '#/common/encryption/shared-text'
import { encryptedColumnName } from '#/database/schema/encrypted'
import { labelColumns, withShownLabel } from '#/transactions/shown-label'
import * as schema from '#/database/schema'
import {
  categoriesTable,
  contactLinksTable,
  contactsTable,
  receivablePaymentsTable,
  receivablesTable,
  sharedClaimsTable,
  transactionSplitsTable,
  transactionsTable,
  usersTable,
} from '#/database/schema'
import type {
  AcceptLinkDto,
  AskLinkDto,
  ContactLinkInfoDto,
  ExpenseGuessDto,
  IncomingLinkDto,
  PendingClaimDto,
  SharedClaimInfoDto,
} from './linked.dto'
import { parisToday } from '#/common/calendar'
import { contactName, contactNamed } from '../contact-names'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

export { SHARED_SHARE_MESSAGE } from '../settled'
/** Answered (409) when the side that owes would let a shared claim go. */
export const SHARED_FORGIVE_MESSAGE =
  'Only the person a shared claim is owed to lets it go'
/** Answered (409) when unlinking what the other side settled. */
export const MIRRORED_PAYMENT_MESSAGE =
  'This repayment comes from the other person: they unlink it on their side'

/** The claims' columns under their link's key (#750). */
const TITLE = encryptedColumnName('shared_claims', 'title')
const DISPUTE_NOTE = encryptedColumnName('shared_claims', 'dispute_note')

/** Default title of a claim, when its expense has no category. */
const DEFAULT_TITLE = 'Dépense'

/**
 * A contact linked to a Capi user (#561, ADR 0009 § 5). Two users who
 * agreed to know each other (`contact_links`) see what one notes as owed by
 * the other (`shared_claims`): the date, the amount and a title chosen by the
 * one who notes it, never their bank label, account or other rows. Each side
 * writes only its own rows: the one who owes gets, in their own session
 * (`sync`), a manual expense without account paid by their contact for the
 * other, with its `i_owe` receivable, as for « Quelqu’un a payé pour moi »;
 * what one side repays or lets go is mirrored on the other side the same way.
 * Names, labels and amounts are never logged.
 */
@Injectable()
export class LinkedService {
  constructor(private readonly database: DatabaseService) {}

  private get db(): Db {
    return this.database.db
  }

  // --- Links ----------------------------------------------------------------

  /** Requests addressed to the signed-in user, not answered yet. */
  async incoming(executor: Executor = this.db): Promise<IncomingLinkDto[]> {
    const me = await currentUser(executor)
    const rows = await executor
      .select({
        id: contactLinksTable.id,
        fromName: usersTable.name,
        askedAt: contactLinksTable.createdAt,
      })
      .from(contactLinksTable)
      .innerJoin(usersTable, eq(usersTable.id, contactLinksTable.fromUserId))
      .where(
        and(
          isNull(contactLinksTable.toUserId),
          sql`${contactLinksTable.toEmail} = app_user_email()`,
          sql`${contactLinksTable.fromUserId} <> ${me}`,
        ),
      )
      .orderBy(contactLinksTable.createdAt)
    return rows
  }

  /** The link state of each of the user's contacts that has one. */
  async linksOf(
    executor: Executor = this.db,
  ): Promise<Map<string, ContactLinkInfoDto>> {
    const me = await currentUser(executor)
    const other = sql`case when ${contactLinksTable.fromUserId} = ${me} then ${contactLinksTable.toUserId} else ${contactLinksTable.fromUserId} end`
    const rows = await executor
      .select({
        fromUserId: contactLinksTable.fromUserId,
        fromContactId: contactLinksTable.fromContactId,
        toContactId: contactLinksTable.toContactId,
        toEmail: contactLinksTable.toEmail,
        acceptedAt: contactLinksTable.acceptedAt,
        otherName: usersTable.name,
      })
      .from(contactLinksTable)
      .leftJoin(usersTable, eq(usersTable.id, other))
      .where(
        or(
          eq(contactLinksTable.fromUserId, me),
          eq(contactLinksTable.toUserId, me),
        ),
      )
    const links = new Map<string, ContactLinkInfoDto>()
    for (const row of rows) {
      const mine = row.fromUserId === me
      const contactId = mine ? row.fromContactId : row.toContactId
      if (contactId === null) continue
      links.set(contactId, {
        state: row.acceptedAt === null ? 'asked' : 'linked',
        email: mine ? row.toEmail : null,
        userName: row.acceptedAt === null ? null : row.otherName,
      })
    }
    return links
  }

  /**
   * Asks to link one of the user's contacts to the Capi user with `email`.
   * The answer is the same whether such a user exists or not: the request
   * waits until someone with that email signs in.
   */
  async ask(contactId: string, dto: AskLinkDto): Promise<ContactLinkInfoDto> {
    const email = dto.email.trim().toLowerCase()
    return this.db.transaction(async (tx) => {
      const [contact] = await tx
        .select({ archivedAt: contactsTable.archivedAt })
        .from(contactsTable)
        .where(eq(contactsTable.id, contactId))
      if (!contact) throw new NotFoundException('Contact not found')
      if (contact.archivedAt !== null) {
        throw new BadRequestException('An archived contact cannot be linked')
      }
      const [mine] = await tx.execute<{ email: string | null }>(
        sql`select app_user_email() as email`,
      )
      if (mine?.email === email) {
        throw new BadRequestException('A contact is linked to someone else')
      }
      const [existing] = await tx
        .select({ id: contactLinksTable.id })
        .from(contactLinksTable)
        .where(
          or(
            eq(contactLinksTable.fromContactId, contactId),
            eq(contactLinksTable.toContactId, contactId),
          ),
        )
      if (existing) {
        throw new ConflictException('This contact is already linked')
      }
      await tx
        .insert(contactLinksTable)
        .values({ fromContactId: contactId, toEmail: email })
      return { state: 'asked', email, userName: null }
    })
  }

  /**
   * Accepts a request addressed to the user, naming their own contact for
   * the one who asked: an existing one, or a new one by name.
   */
  async accept(dto: AcceptLinkDto): Promise<void> {
    if ((dto.contactId === undefined) === (dto.contactName === undefined)) {
      throw new BadRequestException('Give contactId or contactName')
    }
    await this.db.transaction(async (tx) => {
      const link = await this.requestFor(tx, dto.linkId)
      const me = await currentUser(tx)
      let contactId = dto.contactId
      if (contactId !== undefined) {
        const [contact] = await tx
          .select({ id: contactsTable.id })
          .from(contactsTable)
          .where(eq(contactsTable.id, contactId))
        if (!contact) {
          throw new BadRequestException('contactId does not match any contact')
        }
      } else {
        const name = dto.contactName!.trim()
        if (name === '') throw new BadRequestException('contactName is empty')
        const [same] = await tx
          .select({ id: contactsTable.id })
          .from(contactsTable)
          .where(contactNamed(name))
        contactId =
          same?.id ??
          (
            await tx
              .insert(contactsTable)
              .values(contactName(name))
              .returning({ id: contactsTable.id })
          )[0].id
      }
      const [taken] = await tx
        .select({ id: contactLinksTable.id })
        .from(contactLinksTable)
        .where(
          or(
            eq(contactLinksTable.fromContactId, contactId),
            eq(contactLinksTable.toContactId, contactId),
          ),
        )
      if (taken) throw new ConflictException('This contact is already linked')
      const [pair] = await tx
        .select({ id: contactLinksTable.id })
        .from(contactLinksTable)
        .where(
          and(
            isNotNull(contactLinksTable.acceptedAt),
            or(
              and(
                eq(contactLinksTable.fromUserId, link.fromUserId),
                eq(contactLinksTable.toUserId, me),
              ),
              and(
                eq(contactLinksTable.fromUserId, me),
                eq(contactLinksTable.toUserId, link.fromUserId),
              ),
            ),
          ),
        )
      if (pair) throw new ConflictException('You are already linked')
      await tx
        .update(contactLinksTable)
        .set({ toUserId: me, toContactId: contactId, acceptedAt: new Date() })
        .where(eq(contactLinksTable.id, link.id))
    })
  }

  /** Declines a request addressed to the user: it is deleted. */
  async decline(linkId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const link = await this.requestFor(tx, linkId)
      await tx
        .delete(contactLinksTable)
        .where(eq(contactLinksTable.id, link.id))
    })
  }

  /**
   * Cancels a request or unlinks, from either side, by the user's own
   * contact. The shared claims go with the link; each side's own rows stay.
   */
  async unlink(contactId: string): Promise<void> {
    const deleted = await this.db
      .delete(contactLinksTable)
      .where(
        or(
          eq(contactLinksTable.fromContactId, contactId),
          eq(contactLinksTable.toContactId, contactId),
        ),
      )
      .returning({ id: contactLinksTable.id })
    if (deleted.length === 0) {
      throw new NotFoundException('This contact is not linked')
    }
  }

  private async requestFor(tx: Tx, linkId: string) {
    const me = await currentUser(tx)
    const [link] = await tx
      .select({
        id: contactLinksTable.id,
        fromUserId: contactLinksTable.fromUserId,
      })
      .from(contactLinksTable)
      .where(
        and(
          eq(contactLinksTable.id, linkId),
          isNull(contactLinksTable.toUserId),
          sql`${contactLinksTable.toEmail} = app_user_email()`,
          sql`${contactLinksTable.fromUserId} <> ${me}`,
        ),
      )
      .for('update')
    // The same answer for a request that never existed or is someone else's.
    if (!link) throw new NotFoundException('Link request not found')
    return link
  }

  // --- Claims ---------------------------------------------------------------

  /** What each of the user's receivables shares with the other side. */
  async claimsOf(
    executor: Executor,
    receivableIds: string[],
  ): Promise<Map<string, SharedClaimInfoDto>> {
    const claims = new Map<string, SharedClaimInfoDto>()
    if (receivableIds.length === 0) return claims
    const me = await currentUser(executor)
    const c = sharedClaimsTable
    const other = sql`case when ${c.fromUserId} = ${me} then ${c.toUserId} else ${c.fromUserId} end`
    const rows = await executor
      .select({
        fromUserId: c.fromUserId,
        fromReceivableId: c.fromReceivableId,
        toReceivableId: c.toReceivableId,
        notedBy: c.notedBy,
        title: c.title,
        state: c.state,
        disputeNote: c.disputeNote,
        otherName: usersTable.name,
      })
      .from(c)
      .innerJoin(usersTable, eq(usersTable.id, other))
      .where(
        or(
          inArray(c.fromReceivableId, receivableIds),
          inArray(c.toReceivableId, receivableIds),
        ),
      )
    for (const row of rows) {
      const creditor = row.fromUserId === me
      const id = creditor ? row.fromReceivableId : row.toReceivableId
      if (id === null) continue
      const iNoted = creditor === (row.notedBy === 'creditor')
      claims.set(id, {
        notedBy: iNoted ? 'me' : 'them',
        otherName: row.otherName,
        title: row.title,
        state: row.state,
        disputeNote: row.disputeNote,
        removed:
          (row.notedBy === 'creditor'
            ? row.fromReceivableId
            : row.toReceivableId) === null,
      })
    }
    return claims
  }

  /**
   * Per contact of the user, the claims the other noted for them and they
   * have not answered yet (either way, #705), unless removed.
   */
  async newByContact(executor: Executor): Promise<Map<string, number>> {
    const c = sharedClaimsTable
    const l = contactLinksTable
    const contactId = sql<string>`case when ${l.fromUserId} = app_user_id() then ${l.fromContactId} else ${l.toContactId} end`
    const rows = await executor
      .select({ contactId, count: sql<number>`count(*)::int` })
      .from(c)
      .innerJoin(l, eq(l.id, c.linkId))
      .where(and(eq(c.state, 'new'), ANSWERED_BY_ME, NOT_REMOVED))
      .groupBy(contactId)
    return new Map(rows.map((row) => [row.contactId, row.count]))
  }

  /**
   * What the other noted as owed to the user (« X a payé pour moi », #705)
   * that the user has not linked to an expense of theirs yet, unless
   * removed: shown in « On me doit » with Capi's guess of the expense.
   */
  async pending(
    executor: Executor,
    contactId?: string,
  ): Promise<PendingClaimDto[]> {
    const c = sharedClaimsTable
    const l = contactLinksTable
    const rows = await executor
      .select({
        claimId: c.id,
        contactId: l.toContactId,
        fromContactId: l.fromContactId,
        linkFrom: l.fromUserId,
        title: c.title,
        bookedOn: c.bookedOn,
        amountCents: c.amountCents,
        state: c.state,
        disputeNote: c.disputeNote,
        otherName: usersTable.name,
      })
      .from(c)
      .innerJoin(l, eq(l.id, c.linkId))
      .innerJoin(usersTable, eq(usersTable.id, c.toUserId))
      .where(
        and(
          eq(c.notedBy, 'debtor'),
          sql`${c.fromUserId} = app_user_id()`,
          isNull(c.fromReceivableId),
          isNotNull(c.toReceivableId),
        ),
      )
      .orderBy(c.bookedOn, c.id)
    const me = rows.length > 0 ? await currentUser(executor) : ''
    const out: PendingClaimDto[] = []
    for (const row of rows) {
      const mine = (row.linkFrom === me ? row.fromContactId : row.contactId)!
      if (contactId !== undefined && mine !== contactId) continue
      out.push({
        claimId: row.claimId,
        contactId: mine,
        otherName: row.otherName,
        title: row.title,
        bookedOn: row.bookedOn,
        amountCents: row.amountCents,
        state: row.state,
        disputeNote: row.disputeNote,
        guess: (await this.expenses(row.claimId, 1, executor))[0] ?? null,
      })
    }
    return out
  }

  /**
   * The user's expenses a claim noted for them may be on (#705), best
   * first: paid from one of their accounts, not split, within a week of
   * its day, with room left for it, not shared with that person yet.
   */
  async expenses(
    claimId: string,
    limit = 8,
    executor: Executor = this.db,
  ): Promise<ExpenseGuessDto[]> {
    const claim = await this.pendingClaim(executor, claimId)
    const t = transactionsTable
    const used = sql`coalesce((select sum(r.amount_cents) from ${receivablesTable} r where r.transaction_id = ${t.id} and r.direction = 'owed_to_me'), 0) + coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.transaction_id = ${t.id}), 0)`
    const days = sql`abs(${t.bookingDate} - ${claim.bookedOn}::date)`
    const rows = await executor
      .select({
        transactionId: t.id,
        ...labelColumns,
        bookingDate: t.bookingDate,
        amountCents: t.amountCents,
        categoryIcon: categoriesTable.icon,
        categoryColor: categoriesTable.color,
      })
      .from(t)
      .leftJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
      .where(
        and(
          isNotNull(t.accountId),
          eq(t.kind, 'expense'),
          sql`-${t.amountCents} - (${used}) >= ${claim.amountCents}`,
          sql`${days} <= 7`,
          sql`not exists (select 1 from ${transactionSplitsTable} s where s.transaction_id = ${t.id})`,
          sql`not exists (select 1 from ${receivablesTable} r where r.transaction_id = ${t.id} and r.contact_id = ${claim.contactId})`,
        ),
      )
      .orderBy(
        days,
        sql`abs(-${t.amountCents} - 2 * ${claim.amountCents})`,
        t.id,
      )
      .limit(limit)
    return rows.map(withShownLabel).map((row) => ({
      transactionId: row.transactionId,
      label: row.label,
      bookingDate: row.bookingDate,
      amountCents: -row.amountCents,
      categoryIcon: row.categoryIcon,
      categoryColor: row.categoryColor,
    }))
  }

  /**
   * A claim noted for the user as owed to them and not linked yet, locked
   * when `lock`: its amount, day and the user's contact for the other.
   */
  async pendingClaim(executor: Executor, claimId: string, lock = false) {
    const c = sharedClaimsTable
    const l = contactLinksTable
    const query = executor
      .select({
        id: c.id,
        amountCents: c.amountCents,
        bookedOn: c.bookedOn,
        state: c.state,
        contactId: sql<string>`case when ${l.fromUserId} = app_user_id() then ${l.fromContactId} else ${l.toContactId} end`,
      })
      .from(c)
      .innerJoin(l, eq(l.id, c.linkId))
      .where(
        and(
          eq(c.id, claimId),
          eq(c.notedBy, 'debtor'),
          sql`${c.fromUserId} = app_user_id()`,
          isNull(c.fromReceivableId),
          isNotNull(c.toReceivableId),
        ),
      )
    const [claim] = lock ? await query.for('update', { of: c }) : await query
    // The same answer for a claim that never existed or is someone else's.
    if (!claim) throw new NotFoundException('Nothing to link here')
    return claim
  }

  /** Links a claim noted for the user to their new share (`OwedService`). */
  async linkShare(
    tx: Tx,
    claimId: string,
    receivableId: string,
    agree: boolean,
  ): Promise<void> {
    await tx
      .update(sharedClaimsTable)
      .set({
        fromReceivableId: receivableId,
        ...(agree ? { state: 'accepted' as const, disputeNote: null } : {}),
      })
      .where(eq(sharedClaimsTable.id, claimId))
  }

  /** « D’accord » / « Contester » on a claim not linked yet (#705). */
  async answerPending(
    claimId: string,
    set: Pick<typeof sharedClaimsTable.$inferInsert, 'state' | 'disputeNote'>,
  ): Promise<void> {
    if (set.state === 'disputed' && !set.disputeNote?.trim()) {
      throw new BadRequestException('note is empty')
    }
    await this.db.transaction(async (tx) => {
      await this.pendingClaim(tx, claimId, true)
      const [claim] = await tx
        .select({ linkId: sharedClaimsTable.linkId })
        .from(sharedClaimsTable)
        .where(eq(sharedClaimsTable.id, claimId))
      const note = set.disputeNote?.trim()
      await tx
        .update(sharedClaimsTable)
        .set({
          ...set,
          disputeNote: note
            ? sealShared(claim.linkId, DISPUTE_NOTE, note)
            : null,
        })
        .where(eq(sharedClaimsTable.id, claimId))
    })
  }

  /** « D’accord »: the user agrees with a claim they owe. */
  async agree(receivableId: string): Promise<void> {
    await this.answer(receivableId, { state: 'accepted', disputeNote: null })
  }

  /** « Contester »: the user disputes a claim they owe, with a word. */
  async dispute(receivableId: string, note: string): Promise<void> {
    const text = note.trim()
    if (text === '') throw new BadRequestException('note is empty')
    await this.answer(receivableId, { state: 'disputed', disputeNote: text })
  }

  /** The title the other side reads, chosen by the one who noted it. */
  async setTitle(receivableId: string, title: string): Promise<void> {
    const text = title.trim()
    if (text === '') throw new BadRequestException('title is empty')
    const [claim] = await this.db
      .select({ id: sharedClaimsTable.id, linkId: sharedClaimsTable.linkId })
      .from(sharedClaimsTable)
      .where(notedByMeOn(receivableId))
    if (!claim) {
      throw new NotFoundException('This share is not shared with anyone')
    }
    await this.db
      .update(sharedClaimsTable)
      .set({ title: sealShared(claim.linkId, TITLE, text) })
      .where(eq(sharedClaimsTable.id, claim.id))
  }

  private async answer(
    receivableId: string,
    set: Pick<typeof sharedClaimsTable.$inferInsert, 'state' | 'disputeNote'>,
  ): Promise<void> {
    const [claim] = await this.db
      .select({ id: sharedClaimsTable.id, linkId: sharedClaimsTable.linkId })
      .from(sharedClaimsTable)
      .where(answeredByMeOn(receivableId))
    if (!claim) {
      throw new NotFoundException('Nobody noted this share for you')
    }
    await this.db
      .update(sharedClaimsTable)
      .set({
        ...set,
        disputeNote: set.disputeNote
          ? sealShared(claim.linkId, DISPUTE_NOTE, set.disputeNote)
          : null,
      })
      .where(eq(sharedClaimsTable.id, claim.id))
  }

  /**
   * Whether one of `receivableIds` is the side of a claim the user owes
   * (noted by either): only the creditor lets it go.
   */
  async owesClaimOn(
    executor: Executor,
    receivableIds: string[],
  ): Promise<boolean> {
    if (receivableIds.length === 0) return false
    const [row] = await executor
      .select({ id: sharedClaimsTable.id })
      .from(sharedClaimsTable)
      .where(inArray(sharedClaimsTable.toReceivableId, receivableIds))
      .limit(1)
    return row !== undefined
  }

  /**
   * Whether one of `receivableIds` is the side of a claim the other noted
   * as owed by the user: disputed, never removed (#561). What the user
   * noted themselves (#705) they remove like any item.
   */
  async owesNotedClaimOn(
    executor: Executor,
    receivableIds: string[],
  ): Promise<boolean> {
    if (receivableIds.length === 0) return false
    const [row] = await executor
      .select({ id: sharedClaimsTable.id })
      .from(sharedClaimsTable)
      .where(
        and(
          eq(sharedClaimsTable.notedBy, 'creditor'),
          inArray(sharedClaimsTable.toReceivableId, receivableIds),
        ),
      )
      .limit(1)
    return row !== undefined
  }

  /**
   * Brings the user's side of every link up to date, in their own session:
   * shares their new shares with a linked contact, writes the expenses noted
   * for them, follows a new amount, and mirrors what the other side repaid
   * or let go. Run before every read of money owed; idempotent.
   */
  async sync(tx: Tx, now: Date = new Date()): Promise<void> {
    const me = await currentUser(tx)
    const links = await tx
      .select({
        id: contactLinksTable.id,
        fromUserId: contactLinksTable.fromUserId,
        toUserId: contactLinksTable.toUserId,
        fromContactId: contactLinksTable.fromContactId,
        toContactId: contactLinksTable.toContactId,
        acceptedAt: contactLinksTable.acceptedAt,
      })
      .from(contactLinksTable)
      .where(
        and(
          isNotNull(contactLinksTable.acceptedAt),
          or(
            eq(contactLinksTable.fromUserId, me),
            eq(contactLinksTable.toUserId, me),
          ),
        ),
      )
    if (links.length === 0) return
    const today = parisToday(now)
    for (const link of links) {
      const mine = link.fromUserId === me
      const side = {
        linkId: link.id,
        contactId: (mine ? link.fromContactId : link.toContactId)!,
        otherId: (mine ? link.toUserId : link.fromUserId)!,
        acceptedAt: link.acceptedAt!,
      }
      await this.shareNew(tx, side)
      await this.shareNewDebts(tx, me, side)
    }
    await this.syncNoted(tx, me, today, now)
    await this.syncOwed(tx, me, links, today, now)
    await this.syncCredited(tx, me, today, now)
  }

  /**
   * Shares the user's `i_owe` items towards a linked contact (« X a payé
   * pour moi », #705) that are not a claim's side yet: those still open,
   * and any made since the link. The other answers them in « On me doit ».
   */
  private async shareNewDebts(
    tx: Tx,
    me: string,
    link: {
      linkId: string
      contactId: string
      otherId: string
      acceptedAt: Date
    },
  ): Promise<void> {
    const r = receivablesTable
    const t = transactionsTable
    const s = transactionSplitsTable
    const paid = sql`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${r.id}), 0)`
    const rows = await tx
      .select({
        id: r.id,
        amountCents: r.amountCents,
        bookingDate: t.bookingDate,
        categoryName: categoriesTable.name,
      })
      .from(r)
      .innerJoin(t, eq(t.id, r.transactionId))
      .leftJoin(s, eq(s.id, r.splitId))
      .leftJoin(
        categoriesTable,
        eq(categoriesTable.id, sql`coalesce(${s.categoryId}, ${t.categoryId})`),
      )
      .where(
        and(
          eq(r.contactId, link.contactId),
          eq(r.direction, 'i_owe'),
          // A part of an income the owner shares (#950) has no bill on
          // their side to link: kept to himself for now.
          isNotNull(t.paidByContactId),
          sql`not exists (select 1 from ${sharedClaimsTable} c where c.to_receivable_id = ${r.id})`,
          or(
            sql`${r.amountCents} > ${paid} + ${r.forgivenCents}`,
            gte(r.createdAt, link.acceptedAt),
          ),
        ),
      )
    if (rows.length === 0) return
    await tx.insert(sharedClaimsTable).values(
      rows.map((row) => ({
        linkId: link.linkId,
        notedBy: 'debtor' as const,
        fromUserId: link.otherId,
        toUserId: me,
        toReceivableId: row.id,
        title: sealShared(
          link.linkId,
          TITLE,
          row.categoryName ?? DEFAULT_TITLE,
        ),
        bookedOn: row.bookingDate,
        amountCents: row.amountCents,
      })),
    )
  }

  /**
   * Shares the user's `owed_to_me` shares with a linked contact that have no
   * claim yet: those still open, and any made since the link.
   */
  private async shareNew(
    tx: Tx,
    link: {
      linkId: string
      contactId: string
      otherId: string
      acceptedAt: Date
    },
  ): Promise<void> {
    const r = receivablesTable
    const t = transactionsTable
    const s = transactionSplitsTable
    const paid = sql`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${r.id}), 0)`
    const rows = await tx
      .select({
        id: r.id,
        amountCents: r.amountCents,
        bookingDate: t.bookingDate,
        categoryName: categoriesTable.name,
      })
      .from(r)
      .innerJoin(t, eq(t.id, r.transactionId))
      .leftJoin(s, eq(s.id, r.splitId))
      .leftJoin(
        categoriesTable,
        eq(categoriesTable.id, sql`coalesce(${s.categoryId}, ${t.categoryId})`),
      )
      .where(
        and(
          eq(r.contactId, link.contactId),
          eq(r.direction, 'owed_to_me'),
          sql`not exists (select 1 from ${sharedClaimsTable} c where c.from_receivable_id = ${r.id})`,
          or(
            sql`${r.amountCents} > ${paid} + ${r.forgivenCents}`,
            gte(r.createdAt, link.acceptedAt),
          ),
        ),
      )
    if (rows.length === 0) return
    await tx.insert(sharedClaimsTable).values(
      rows.map((row) => ({
        linkId: link.linkId,
        toUserId: link.otherId,
        fromReceivableId: row.id,
        title: sealShared(
          link.linkId,
          TITLE,
          row.categoryName ?? DEFAULT_TITLE,
        ),
        bookedOn: row.bookingDate,
        amountCents: row.amountCents,
      })),
    )
  }

  /** The claims the user noted: publish their side, mirror the other's. */
  private async syncNoted(
    tx: Tx,
    me: string,
    today: string,
    now: Date,
  ): Promise<void> {
    const c = sharedClaimsTable
    const claims = await tx
      .select()
      .from(c)
      .where(
        or(
          and(
            eq(c.notedBy, 'creditor'),
            eq(c.fromUserId, me),
            isNotNull(c.fromReceivableId),
          ),
          and(
            eq(c.notedBy, 'debtor'),
            eq(c.toUserId, me),
            isNotNull(c.toReceivableId),
          ),
        ),
      )
    for (const claim of claims) {
      if (claim.notedBy === 'debtor') {
        await this.syncNotedDebt(tx, claim, today, now)
        continue
      }
      const receivableId = claim.fromReceivableId!
      const own = await this.settledOn(tx, receivableId)
      if (!own) continue
      const amountChanged = own.amountCents !== claim.amountCents
      const set: Partial<typeof sharedClaimsTable.$inferInsert> = {}
      if (amountChanged) {
        set.amountCents = own.amountCents
        set.state = 'new'
        set.disputeNote = null
      }
      if (own.bookingDate !== claim.bookedOn) set.bookedOn = own.bookingDate
      if (own.realCents !== claim.fromRepaidCents) {
        set.fromRepaidCents = own.realCents
      }
      if (own.forgivenCents !== claim.fromForgivenCents) {
        set.fromForgivenCents = own.forgivenCents
      }
      // Mirrored first: what is published never counts what came from them.
      await this.setMirrored(
        tx,
        receivableId,
        Math.max(
          0,
          Math.min(
            claim.toRepaidCents - own.realCents,
            own.amountCents - own.realCents - own.forgivenCents,
          ),
        ),
        own,
        today,
      )
      if (Object.keys(set).length > 0) {
        await tx
          .update(sharedClaimsTable)
          .set(set)
          .where(eq(sharedClaimsTable.id, claim.id))
      }
    }
  }

  /**
   * A claim the user noted as owed by them (#705): publish its day, amount
   * and what they repaid; mirror what the creditor received or let go.
   */
  private async syncNotedDebt(
    tx: Tx,
    claim: typeof sharedClaimsTable.$inferSelect,
    today: string,
    now: Date,
  ): Promise<void> {
    const receivableId = claim.toReceivableId!
    const own = await this.settledOn(tx, receivableId)
    if (!own) return
    const set: Partial<typeof sharedClaimsTable.$inferInsert> = {}
    if (own.amountCents !== claim.amountCents) {
      set.amountCents = own.amountCents
      set.state = 'new'
      set.disputeNote = null
    }
    if (own.bookingDate !== claim.bookedOn) set.bookedOn = own.bookingDate
    const room = own.amountCents - own.realCents
    const forgiven = Math.max(0, Math.min(claim.fromForgivenCents, room))
    const mirrored = Math.max(
      0,
      Math.min(claim.fromRepaidCents - own.realCents, room - forgiven),
    )
    // Lowered first, raised last: the share is never exceeded.
    if (mirrored < own.mirroredCents) {
      await this.setMirrored(tx, receivableId, mirrored, own, today)
    }
    if (forgiven !== own.forgivenCents) {
      await this.setForgiven(tx, receivableId, forgiven, now)
    }
    if (mirrored > own.mirroredCents) {
      await this.setMirrored(tx, receivableId, mirrored, own, today)
    }
    if (own.realCents !== claim.toRepaidCents) set.toRepaidCents = own.realCents
    if (Object.keys(set).length > 0) {
      await tx
        .update(sharedClaimsTable)
        .set(set)
        .where(eq(sharedClaimsTable.id, claim.id))
    }
  }

  /**
   * The claims noted for the user as owed to them (#705): once they linked
   * one to an expense, it follows the amount (or goes back to « à relier »
   * when it no longer fits), mirrors what the other repaid and publishes
   * what the user received or let go. Removed by the other: gone here too
   * unless settled.
   */
  private async syncCredited(
    tx: Tx,
    me: string,
    today: string,
    now: Date,
  ): Promise<void> {
    const c = sharedClaimsTable
    const claims = await tx
      .select()
      .from(c)
      .where(and(eq(c.notedBy, 'debtor'), eq(c.fromUserId, me)))
    for (const claim of claims) {
      const receivableId = claim.fromReceivableId
      if (receivableId === null) {
        if (claim.toReceivableId === null) {
          await tx.delete(c).where(eq(c.id, claim.id))
        } else if (
          claim.fromRepaidCents !== 0 ||
          claim.fromForgivenCents !== 0
        ) {
          await tx
            .update(c)
            .set({ fromRepaidCents: 0, fromForgivenCents: 0 })
            .where(eq(c.id, claim.id))
        }
        continue
      }
      const own = await this.settledOn(tx, receivableId)
      if (!own) continue
      if (claim.toReceivableId === null) {
        if (own.realCents + own.forgivenCents === 0) {
          await this.unlinkShare(tx, claim.id, receivableId, own, today)
          await tx.delete(c).where(eq(c.id, claim.id))
        }
        continue
      }
      if (own.amountCents !== claim.amountCents) {
        const fits =
          claim.amountCents >= own.realCents &&
          claim.amountCents - own.amountCents <=
            (await this.roomOn(tx, own.transactionId))
        if (!fits) {
          // It no longer fits: back to « à relier », unless repaid here.
          if (own.realCents === 0) {
            await this.setForgiven(tx, receivableId, 0, now)
            await this.unlinkShare(tx, claim.id, receivableId, own, today)
            await tx
              .update(c)
              .set({ fromRepaidCents: 0, fromForgivenCents: 0 })
              .where(eq(c.id, claim.id))
          }
          continue
        }
        await this.setMirrored(tx, receivableId, 0, own, today)
        const forgiven = Math.min(
          own.forgivenCents,
          claim.amountCents - own.realCents,
        )
        if (forgiven !== own.forgivenCents) {
          await this.setForgiven(tx, receivableId, forgiven, now)
          own.forgivenCents = forgiven
        }
        await tx
          .update(receivablesTable)
          .set({ amountCents: claim.amountCents })
          .where(eq(receivablesTable.id, receivableId))
        own.amountCents = claim.amountCents
      }
      const mirrored = Math.max(
        0,
        Math.min(
          claim.toRepaidCents - own.realCents,
          own.amountCents - own.realCents - own.forgivenCents,
        ),
      )
      await this.setMirrored(tx, receivableId, mirrored, own, today)
      const set: Partial<typeof sharedClaimsTable.$inferInsert> = {}
      if (own.realCents !== claim.fromRepaidCents) {
        set.fromRepaidCents = own.realCents
      }
      if (own.forgivenCents !== claim.fromForgivenCents) {
        set.fromForgivenCents = own.forgivenCents
      }
      if (Object.keys(set).length > 0) {
        await tx.update(c).set(set).where(eq(c.id, claim.id))
      }
    }
  }

  /** The user's share of a claim goes; the claim waits to be linked again. */
  private async unlinkShare(
    tx: Tx,
    claimId: string,
    receivableId: string,
    own: Settled,
    today: string,
  ): Promise<void> {
    await this.setMirrored(tx, receivableId, 0, own, today)
    await tx
      .update(sharedClaimsTable)
      .set({ fromReceivableId: null })
      .where(eq(sharedClaimsTable.id, claimId))
    await tx
      .delete(receivablesTable)
      .where(eq(receivablesTable.id, receivableId))
  }

  /** What is left on an expense for more shares (unsplit expenses only). */
  private async roomOn(tx: Tx, transactionId: string): Promise<number> {
    const [row] = await tx.execute<{ room: string }>(
      sql`select (-t.amount_cents
        - coalesce((select sum(r.amount_cents) from ${receivablesTable} r where r.transaction_id = t.id and r.direction = 'owed_to_me'), 0)
        - coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.transaction_id = t.id), 0))::bigint as room
        from ${transactionsTable} t where t.id = ${transactionId}`,
    )
    return Number(row?.room ?? 0)
  }

  /** The claims the user owes: write, follow and mirror their side. */
  private async syncOwed(
    tx: Tx,
    me: string,
    links: {
      id: string
      fromUserId: string
      toContactId: string | null
      fromContactId: string
    }[],
    today: string,
    now: Date,
  ): Promise<void> {
    const contactOf = new Map(
      links.map((link) => [
        link.id,
        link.fromUserId === me ? link.fromContactId : link.toContactId!,
      ]),
    )
    const claims = await tx
      .select()
      .from(sharedClaimsTable)
      .where(
        and(
          eq(sharedClaimsTable.notedBy, 'creditor'),
          eq(sharedClaimsTable.toUserId, me),
        ),
      )
    for (const claim of claims) {
      if (claim.toReceivableId === null) {
        if (claim.fromReceivableId === null) {
          await tx
            .delete(sharedClaimsTable)
            .where(eq(sharedClaimsTable.id, claim.id))
          continue
        }
        const contactId = contactOf.get(claim.linkId)
        if (!contactId) continue
        const [expense] = await tx
          .insert(transactionsTable)
          .values({
            accountId: null,
            paidByContactId: contactId,
            bookingDate: claim.bookedOn,
            amountCents: -claim.amountCents,
            rawLabel: claim.title,
            kind: 'expense',
            categoryId: null,
            needsReview: true,
            manual: true,
            dedupeHash: `manual:${randomUUID()}`,
          })
          .returning({ id: transactionsTable.id })
        const [owed] = await tx
          .insert(receivablesTable)
          .values({
            direction: 'i_owe',
            transactionId: expense.id,
            contactId,
            amountCents: claim.amountCents,
          })
          .returning({ id: receivablesTable.id })
        await tx
          .update(sharedClaimsTable)
          .set({ toReceivableId: owed.id })
          .where(eq(sharedClaimsTable.id, claim.id))
        claim.toReceivableId = owed.id
      }
      const receivableId = claim.toReceivableId
      const own = await this.settledOn(tx, receivableId)
      if (!own) continue
      if (claim.fromReceivableId === null) {
        // Removed by the one who noted it: gone here too unless settled.
        if (own.realCents + own.mirroredCents + own.forgivenCents === 0) {
          await tx
            .update(sharedClaimsTable)
            .set({ toReceivableId: null })
            .where(eq(sharedClaimsTable.id, claim.id))
          await tx
            .delete(transactionsTable)
            .where(eq(transactionsTable.id, own.transactionId))
          await tx
            .delete(sharedClaimsTable)
            .where(eq(sharedClaimsTable.id, claim.id))
        }
        continue
      }
      // The other side's figures, within what this side holds: the amount
      // (never below its own repayments), the part let go, the mirrored
      // repayments. Lowered first, raised last: the share is never exceeded.
      const amount =
        claim.amountCents >= own.realCents ? claim.amountCents : own.amountCents
      const forgiven = Math.max(
        0,
        Math.min(claim.fromForgivenCents, amount - own.realCents),
      )
      const mirrored = Math.max(
        0,
        Math.min(
          claim.fromRepaidCents - own.realCents,
          amount - own.realCents - forgiven,
        ),
      )
      if (mirrored < own.mirroredCents) {
        await this.setMirrored(tx, receivableId, mirrored, own, today)
      }
      if (forgiven < own.forgivenCents) {
        await this.setForgiven(tx, receivableId, forgiven, now)
        own.forgivenCents = forgiven
      }
      if (amount !== own.amountCents) {
        await tx
          .update(transactionsTable)
          .set({ amountCents: -amount, bookingDate: claim.bookedOn })
          .where(eq(transactionsTable.id, own.transactionId))
        await tx
          .update(receivablesTable)
          .set({ amountCents: amount })
          .where(eq(receivablesTable.id, receivableId))
        own.amountCents = amount
      }
      if (forgiven > own.forgivenCents) {
        await this.setForgiven(tx, receivableId, forgiven, now)
        own.forgivenCents = forgiven
      }
      if (mirrored > own.mirroredCents) {
        await this.setMirrored(tx, receivableId, mirrored, own, today)
      }
      const published = Math.min(own.realCents, claim.amountCents)
      if (published !== claim.toRepaidCents) {
        await tx
          .update(sharedClaimsTable)
          .set({ toRepaidCents: published })
          .where(eq(sharedClaimsTable.id, claim.id))
      }
    }
  }

  private async setForgiven(
    tx: Tx,
    receivableId: string,
    cents: number,
    now: Date,
  ): Promise<void> {
    await tx
      .update(receivablesTable)
      .set({
        forgivenCents: cents,
        forgivenAt: cents > 0 ? now : null,
        forgivenNote: null,
      })
      .where(eq(receivablesTable.id, receivableId))
  }

  /**
   * Sets what this side holds as settled by the other to `target` cents: one
   * mirrored repayment, rewritten only when it changes.
   */
  private async setMirrored(
    tx: Tx,
    receivableId: string,
    target: number,
    own: Settled,
    today: string,
  ): Promise<void> {
    if (target === own.mirroredCents) return
    await tx
      .delete(receivablePaymentsTable)
      .where(
        and(
          eq(receivablePaymentsTable.receivableId, receivableId),
          eq(receivablePaymentsTable.mirrored, true),
        ),
      )
    if (target > 0) {
      await tx.insert(receivablePaymentsTable).values({
        receivableId,
        amountCents: target,
        paidOn: today,
        mirrored: true,
      })
    }
    own.mirroredCents = target
  }

  private async settledOn(
    tx: Tx,
    receivableId: string,
  ): Promise<Settled | undefined> {
    const [row] = await tx
      .select({
        transactionId: receivablesTable.transactionId,
        amountCents: receivablesTable.amountCents,
        forgivenCents: receivablesTable.forgivenCents,
        bookingDate: transactionsTable.bookingDate,
        realCents:
          sql<number>`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${receivablesTable.id} and not p.mirrored), 0)`.mapWith(
            Number,
          ),
        mirroredCents:
          sql<number>`coalesce((select sum(p.amount_cents) from ${receivablePaymentsTable} p where p.receivable_id = ${receivablesTable.id} and p.mirrored), 0)`.mapWith(
            Number,
          ),
      })
      .from(receivablesTable)
      .innerJoin(
        transactionsTable,
        eq(transactionsTable.id, receivablesTable.transactionId),
      )
      .where(eq(receivablesTable.id, receivableId))
      .for('update', { of: receivablesTable })
    return row
  }
}

/** What one side holds as settled on one of its receivables. */
interface Settled {
  transactionId: string
  amountCents: number
  forgivenCents: number
  bookingDate: string
  /** Its own repayments (transfers, « Réglé autrement », offsets). */
  realCents: number
  /** What the other side settled, mirrored here. */
  mirroredCents: number
}

const c = sharedClaimsTable

/** Claims the signed-in user answers (the other noted them). */
const ANSWERED_BY_ME = sql`case when ${c.notedBy} = 'creditor' then ${c.toUserId} else ${c.fromUserId} end = app_user_id()`

/** Claims whose noter still holds their share. */
const NOT_REMOVED = sql`(case when ${c.notedBy} = 'creditor' then ${c.fromReceivableId} else ${c.toReceivableId} end) is not null`

/** The claim the signed-in user noted, on their share `receivableId`. */
function notedByMeOn(receivableId: string) {
  return or(
    and(
      eq(c.notedBy, 'creditor'),
      eq(c.fromReceivableId, receivableId),
      sql`${c.fromUserId} = app_user_id()`,
    ),
    and(
      eq(c.notedBy, 'debtor'),
      eq(c.toReceivableId, receivableId),
      sql`${c.toUserId} = app_user_id()`,
    ),
  )
}

/** The claim the signed-in user answers, on their share `receivableId`. */
function answeredByMeOn(receivableId: string) {
  return or(
    and(
      eq(c.notedBy, 'creditor'),
      eq(c.toReceivableId, receivableId),
      sql`${c.toUserId} = app_user_id()`,
    ),
    and(
      eq(c.notedBy, 'debtor'),
      eq(c.fromReceivableId, receivableId),
      sql`${c.fromUserId} = app_user_id()`,
    ),
  )
}

/** The signed-in user (`app.user_id`). */
async function currentUser(executor: Executor): Promise<string> {
  const [row] = await executor.execute<{ id: string | null }>(
    sql`select app_user_id() as id`,
  )
  if (!row?.id) throw new Error('No user in this transaction')
  return row.id
}

/**
 * Makes room for a repayment of the user's own on a receivable where the
 * other side's settlement was mirrored: the mirrored part gives way first,
 * since the real one replaces it (`linkRepayment`).
 */
export async function giveWayToRepayment(
  executor: Executor,
  receivableId: string,
  cents: number,
): Promise<number> {
  const mirrored = await executor
    .select({
      id: receivablePaymentsTable.id,
      amountCents: receivablePaymentsTable.amountCents,
    })
    .from(receivablePaymentsTable)
    .where(
      and(
        eq(receivablePaymentsTable.receivableId, receivableId),
        eq(receivablePaymentsTable.mirrored, true),
      ),
    )
  let freed = 0
  for (const payment of mirrored) {
    if (freed >= cents) break
    const take = Math.min(payment.amountCents, cents - freed)
    if (take === payment.amountCents) {
      await executor
        .delete(receivablePaymentsTable)
        .where(eq(receivablePaymentsTable.id, payment.id))
    } else {
      await executor
        .update(receivablePaymentsTable)
        .set({ amountCents: payment.amountCents - take })
        .where(eq(receivablePaymentsTable.id, payment.id))
    }
    freed += take
  }
  return freed
}
