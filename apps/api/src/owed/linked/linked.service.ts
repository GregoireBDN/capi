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
import { todayInParis } from '#/recurring/dates'
import type {
  AcceptLinkDto,
  AskLinkDto,
  ContactLinkInfoDto,
  IncomingLinkDto,
  SharedClaimInfoDto,
} from './linked.dto'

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
          .where(sql`lower(${contactsTable.name}) = lower(${name})`)
        contactId =
          same?.id ??
          (
            await tx
              .insert(contactsTable)
              .values({ name })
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
      const mine = row.fromUserId === me
      const id = mine ? row.fromReceivableId : row.toReceivableId
      if (id === null) continue
      claims.set(id, {
        notedBy: mine ? 'me' : 'them',
        otherName: row.otherName,
        title: row.title,
        state: row.state,
        disputeNote: row.disputeNote,
        removed: row.fromReceivableId === null,
      })
    }
    return claims
  }

  /** Per contact of the user, the claims they owe not answered yet. */
  async newByContact(executor: Executor): Promise<Map<string, number>> {
    const rows = await executor
      .select({
        contactId: receivablesTable.contactId,
        count: sql<number>`count(*)::int`,
      })
      .from(sharedClaimsTable)
      .innerJoin(
        receivablesTable,
        eq(receivablesTable.id, sharedClaimsTable.toReceivableId),
      )
      .where(
        and(
          sql`${sharedClaimsTable.toUserId} = app_user_id()`,
          eq(sharedClaimsTable.state, 'new'),
        ),
      )
      .groupBy(receivablesTable.contactId)
    return new Map(rows.map((row) => [row.contactId, row.count]))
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
    const updated = await this.db
      .update(sharedClaimsTable)
      .set({ title: text })
      .where(
        and(
          eq(sharedClaimsTable.fromReceivableId, receivableId),
          sql`${sharedClaimsTable.fromUserId} = app_user_id()`,
        ),
      )
      .returning({ id: sharedClaimsTable.id })
    if (updated.length === 0) {
      throw new NotFoundException('This share is not shared with anyone')
    }
  }

  private async answer(
    receivableId: string,
    set: Pick<typeof sharedClaimsTable.$inferInsert, 'state' | 'disputeNote'>,
  ): Promise<void> {
    const updated = await this.db
      .update(sharedClaimsTable)
      .set(set)
      .where(
        and(
          eq(sharedClaimsTable.toReceivableId, receivableId),
          sql`${sharedClaimsTable.toUserId} = app_user_id()`,
        ),
      )
      .returning({ id: sharedClaimsTable.id })
    if (updated.length === 0) {
      throw new NotFoundException('Nobody noted this share for you')
    }
  }

  /** Whether one of `receivableIds` is the side of a claim the user owes. */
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
    const today = todayInParis(now)
    for (const link of links) {
      const mine = link.fromUserId === me
      await this.shareNew(tx, {
        linkId: link.id,
        contactId: (mine ? link.fromContactId : link.toContactId)!,
        otherId: (mine ? link.toUserId : link.fromUserId)!,
        acceptedAt: link.acceptedAt!,
      })
    }
    await this.syncNoted(tx, me, today)
    await this.syncOwed(tx, me, links, today, now)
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
        title: row.categoryName ?? DEFAULT_TITLE,
        bookedOn: row.bookingDate,
        amountCents: row.amountCents,
      })),
    )
  }

  /** The claims the user noted: publish their side, mirror the other's. */
  private async syncNoted(tx: Tx, me: string, today: string): Promise<void> {
    const claims = await tx
      .select()
      .from(sharedClaimsTable)
      .where(
        and(
          eq(sharedClaimsTable.fromUserId, me),
          isNotNull(sharedClaimsTable.fromReceivableId),
        ),
      )
    for (const claim of claims) {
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
      .where(eq(sharedClaimsTable.toUserId, me))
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
