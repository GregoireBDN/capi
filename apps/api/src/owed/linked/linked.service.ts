import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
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
import { acceptIn, requestFor } from './link-requests'
import { currentUser, syncLinks, TITLE } from './linked-sync'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

/** Answered (409) when the side that owes would let a shared claim go. */
export const SHARED_FORGIVE_MESSAGE =
  'Only the person a shared claim is owed to lets it go'
/** Answered (409) when unlinking what the other side settled. */
export const MIRRORED_PAYMENT_MESSAGE =
  'This repayment comes from the other person: they unlink it on their side'

/** The claims' dispute notes under their link's key (#750). */
const DISPUTE_NOTE = encryptedColumnName('shared_claims', 'dispute_note')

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
    await this.db.transaction((tx) => acceptIn(tx, dto))
  }

  /** Declines a request addressed to the user: it is deleted. */
  async decline(linkId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const link = await requestFor(tx, linkId)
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
   * Brings the user's side of every link up to date, in their own session
   * (`syncLinks`). Run before every read of money owed; idempotent.
   */
  sync(tx: Tx, now: Date = new Date()): Promise<void> {
    return syncLinks(tx, now)
  }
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
